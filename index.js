const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const session = require('express-session');

const app = express();

app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static('uploads'));

app.use(session({
  secret: 'twinzlore-secret-key',
  resave: false,
  saveUninitialized: false
}));

if (!fs.existsSync('uploads')) fs.mkdirSync('uploads');

const usersFile = 'users.json';
const videosFile = 'videos.json';

function readJson(file) {
  if (!fs.existsSync(file)) return [];
  return JSON.parse(fs.readFileSync(file));
}

function saveJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

const storage = multer.diskStorage({
  destination: 'uploads/',
  filename: (req, file, cb) => {
    cb(null, Date.now() + path.extname(file.originalname));
  }
});

const upload = multer({ storage });

function page(title, content) {
  return `
  <html>
  <head>
    <title>${title}</title>
    <style>
      body {
        background: #111;
        color: white;
        font-family: Arial, sans-serif;
        margin: 30px;
      }
      input, textarea, button {
        padding: 10px;
        margin: 5px 0;
      }
      button {
        cursor: pointer;
        background: #ff0033;
        color: white;
        border: none;
        border-radius: 5px;
      }
      video {
        width: 420px;
        max-width: 100%;
        border-radius: 10px;
      }
      .card {
        background: #222;
        padding: 15px;
        margin: 20px 0;
        border-radius: 12px;
      }
      a {
        color: #00ccff;
      }
    </style>
  </head>
  <body>
    ${content}
  </body>
  </html>
  `;
}

function requireLogin(req, res, next) {
  if (!req.session.user) return res.redirect('/login');
  next();
}

app.get('/', (req, res) => {
  const videos = readJson(videosFile);
  const search = (req.query.search || '').toLowerCase();

  const filtered = videos.filter(v =>
    v.title.toLowerCase().includes(search) ||
    v.description.toLowerCase().includes(search)
  );

  const videoHtml = filtered.map(v => `
    <div class="card">
      <h2>${v.title}</h2>
      <p>${v.description}</p>
      <p>Uploaded by: ${v.username}</p>
      <p>Date: ${v.date}</p>

      <video controls>
        <source src="/uploads/${v.filename}">
      </video>

      <p>Likes: ${v.likes}</p>

      <form action="/like" method="POST">
        <input type="hidden" name="id" value="${v.id}">
        <button type="submit">Like</button>
      </form>

      ${req.session.user && req.session.user.username === v.username ? `
        <form action="/edit-title" method="POST">
          <input type="hidden" name="id" value="${v.id}">
          <input type="text" name="title" placeholder="New title" required>
          <button type="submit">Edit Title</button>
        </form>

        <form action="/edit-description" method="POST">
          <input type="hidden" name="id" value="${v.id}">
          <textarea name="description" placeholder="New description" required></textarea>
          <br>
          <button type="submit">Edit Description</button>
        </form>

        <form action="/delete" method="POST">
          <input type="hidden" name="id" value="${v.id}">
          <button type="submit">Delete Video</button>
        </form>
      ` : ''}
    </div>
  `).join('');

  res.send(page('Twinzlore', `
    <h1>Twinzlore Video Upload Site</h1>

    ${req.session.user ? `
      <p>Logged in as: ${req.session.user.username}</p>
      <a href="/logout">Logout</a>
      <br><br>
      <a href="/upload">Upload Video</a>
    ` : `
      <a href="/login">Login</a> | <a href="/signup">Sign Up</a>
    `}

    <hr>

    <form method="GET" action="/">
      <input type="text" name="search" placeholder="Search videos">
      <button type="submit">Search</button>
    </form>

    <h2>Uploaded Videos</h2>
    ${videoHtml || '<p>No videos found.</p>'}
  `));
});

app.get('/signup', (req, res) => {
  res.send(page('Sign Up', `
    <h1>Sign Up</h1>
    <form action="/signup" method="POST">
      <input type="text" name="username" placeholder="Username" required>
      <br>
      <input type="password" name="password" placeholder="Password" required>
      <br>
      <button type="submit">Create Account</button>
    </form>
    <a href="/login">Already have account?</a>
  `));
});

app.post('/signup', async (req, res) => {
  const users = readJson(usersFile);
  const existing = users.find(u => u.username === req.body.username);

  if (existing) return res.send('Username already exists. Go back and try another.');

  const hashedPassword = await bcrypt.hash(req.body.password, 10);

  users.push({
    username: req.body.username,
    password: hashedPassword
  });

  saveJson(usersFile, users);
  res.redirect('/login');
});

app.get('/login', (req, res) => {
  res.send(page('Login', `
    <h1>Login</h1>
    <form action="/login" method="POST">
      <input type="text" name="username" placeholder="Username" required>
      <br>
      <input type="password" name="password" placeholder="Password" required>
      <br>
      <button type="submit">Login</button>
    </form>
    <a href="/signup">Create account</a>
  `));
});

app.post('/login', async (req, res) => {
  const users = readJson(usersFile);
  const user = users.find(u => u.username === req.body.username);

  if (!user) return res.send('User not found.');

  const match = await bcrypt.compare(req.body.password, user.password);

  if (!match) return res.send('Wrong password.');

  req.session.user = { username: user.username };
  res.redirect('/');
});

app.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/');
});

app.get('/upload', requireLogin, (req, res) => {
  res.send(page('Upload Video', `
    <h1>Upload Video</h1>

    <form action="/upload" method="POST" enctype="multipart/form-data">
      <input type="text" name="title" placeholder="Video title" required>
      <br>
      <textarea name="description" placeholder="Video description" required></textarea>
      <br>
      <input type="file" name="video" accept="video/*" required>
      <br>
      <button type="submit">Upload Video</button>
    </form>

    <br>
    <a href="/">Back home</a>
  `));
});

app.post('/upload', requireLogin, upload.single('video'), (req, res) => {
  const videos = readJson(videosFile);

  videos.push({
    id: Date.now().toString(),
    filename: req.file.filename,
    title: req.body.title,
    description: req.body.description,
    username: req.session.user.username,
    likes: 0,
    date: new Date().toLocaleString()
  });

  saveJson(videosFile, videos);
  res.redirect('/');
});

app.post('/like', (req, res) => {
  const videos = readJson(videosFile);
  const video = videos.find(v => v.id === req.body.id);

  if (video) video.likes++;

  saveJson(videosFile, videos);
  res.redirect('/');
});

app.post('/edit-title', requireLogin, (req, res) => {
  const videos = readJson(videosFile);
  const video = videos.find(v => v.id === req.body.id);

  if (video && video.username === req.session.user.username) {
    video.title = req.body.title;
  }

  saveJson(videosFile, videos);
  res.redirect('/');
});

app.post('/edit-description', requireLogin, (req, res) => {
  const videos = readJson(videosFile);
  const video = videos.find(v => v.id === req.body.id);

  if (video && video.username === req.session.user.username) {
    video.description = req.body.description;
  }

  saveJson(videosFile, videos);
  res.redirect('/');
});

app.post('/delete', requireLogin, (req, res) => {
  let videos = readJson(videosFile);
  const video = videos.find(v => v.id === req.body.id);

  if (video && video.username === req.session.user.username) {
    const filePath = path.join(__dirname, 'uploads', video.filename);

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    videos = videos.filter(v => v.id !== req.body.id);
    saveJson(videosFile, videos);
  }

  res.redirect('/');
});

app.listen(3000, () => {
  console.log('Server running on http://localhost:3000');
});