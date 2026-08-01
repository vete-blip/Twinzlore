const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const session = require('express-session');
const pool = require('./database');

const app = express();

pool.query('SELECT NOW()', (err, res) => {
    if (err) {
        console.error('❌ PostgreSQL connection failed:', err.message);
    } else {
        console.log('✅ Connected to PostgreSQL');
    }
});

app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));
app.use(
  "/profile-pictures",
  express.static(path.join(__dirname, "public/profile-pictures"))
);
app.use('/uploads', express.static('uploads'));

app.use(session({
  secret: 'twinzlore-secret-key',
  resave: false,
  saveUninitialized: false
}));

if (!fs.existsSync('uploads')) fs.mkdirSync('uploads');

const usersFile = 'users.json';
const commentsFile = 'comments.json';

if (!fs.existsSync(commentsFile)) fs.writeFileSync(commentsFile, '[]');
const videosFile = 'videos.json';
const notificationsFile = 'notifications.json';
function readJson(file) {
  if (!fs.existsSync(file)) return [];
  return JSON.parse(fs.readFileSync(file));
}

function saveJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}
if (!fs.existsSync(commentsFile)) {
  saveJson(commentsFile, []);
}
const storage = multer.diskStorage({
  destination: 'uploads/',
  filename: (req, file, cb) => {
    cb(null, Date.now() + path.extname(file.originalname));
  }
});
const avatarStorage = multer.diskStorage({
  destination: 'public/profile-pictures/',
  filename: (req, file, cb) => {
    cb(null, 'avatar-' + Date.now() + path.extname(file.originalname));
  }
});

const avatarUpload = multer({ storage: avatarStorage });

const coverStorage = multer.diskStorage({
  destination: 'public/cover-pictures/',
  filename: (req, file, cb) => {
    cb(null, 'cover-' + Date.now() + path.extname(file.originalname));
  }
});

const coverUpload = multer({ storage: coverStorage });
const profileStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === 'cover') {
      cb(null, 'public/cover-pictures/');
    } else {
      cb(null, 'public/profile-pictures/');
    }
  },

  filename: (req, file, cb) => {
    const prefix = file.fieldname === 'cover' ? 'cover-' : 'avatar-';

    cb(
      null,
      prefix + Date.now() + path.extname(file.originalname)
    );
  }
});

const profileUpload = multer({ storage: profileStorage });
const upload = multer({ storage });

function page(title, content, req = null) {
  let notificationCount = 0;

if (req && req.session && req.session.user) {
  const notifications = readJson(notificationsFile);

  notificationCount = notifications.filter(
    n => n.to === req.session.user.username
  ).length;
}
  return `
  <html>
  <head>
    <title>${title}</title>
    <style>
      body {
    background: linear-gradient(180deg,#050505,#120018);
    color: white;
    font-family: Arial, sans-serif;
    margin: 30px;
}

.hero {
    text-align: center;
    padding: 30px;
}

.hero h1 {
    font-size: 60px;
    color: #ff2bd6;
    text-shadow: 0 0 20px #ff2bd6;
}

.card {
    background: #1a1a1a;
    border-radius: 15px;
    padding: 20px;
    margin-bottom: 20px;
    box-shadow: 0 0 15px rgba(255,43,214,0.3);
}

video {
    width: 100%;
    max-width: 700px;
    border-radius: 12px;
}

.btn {
    display: inline-block;
    padding: 12px 24px;
    background: #ff2bd6;
    color: white;
    text-decoration: none;
    border-radius: 25px;
    margin: 5px;
}

.btn:hover {
    box-shadow: 0 0 15px #ff2bd6;
}

input, textarea {
    padding: 12px;
    border-radius: 8px;
    border: none;
}

button {
    background: #ff2bd6;
    color: white;
    border: none;
    padding: 12px 20px;
    border-radius: 8px;
    cursor: pointer;
}
.videoPlayerCard {
  margin-top: 20px;
  max-width: 520px;
}

.mainVideo {
  width: 100%;
  border-radius: 18px;
  border: 2px solid #ff2bd6;
  box-shadow: 0 0 25px rgba(255, 43, 214, 0.5);
  background: #000;
}

.videoActions {
  display: flex;
  gap: 12px;
  margin-top: 12px;
}

.videoActions button {
  background: #ff2bd6;
  color: white;
  border: none;
  padding: 10px 16px;
  border-radius: 999px;
  font-weight: bold;
  cursor: pointer;
}

.videoActions button:hover {
  background: #ff59df;
}
.creatorCard {
  display: flex;
  align-items: center;
  gap: 15px;
  margin: 15px 0;
}

.creatorAvatar {
  width: 60px;
  height: 60px;
  border-radius: 50%;
  background: #ff2bd6;
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 28px;
}

.creatorInfo h4 {
  margin: 0;
  color: white;
}

.creatorInfo p {
  margin: 3px 0;
  color: #ccc;
}
    </style>
  </head>
  <body>
    ${content}

    <script src="/app.js"></script>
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
  const users = readJson(usersFile);
  const comments = readJson(commentsFile);
  const search = (req.query.search || '').toLowerCase();

  const filtered = videos.filter(v =>
    v.title.toLowerCase().includes(search) ||
    v.description.toLowerCase().includes(search)
  );

  const videoHtml = filtered.map(v => `
    <div class="card">
       <h2>${v.title}</h2>
<p>${v.description}</p>

<div class="creatorCard">
  <div class="creatorAvatar">
  <img
  src="${
    (() => {
      const avatar = users.find(u => u.username === v.username)?.avatar;

      if (!avatar) return '';

      return avatar.startsWith('/')
        ? avatar
        : `/uploads/${avatar}`;
    })()
  }"
  style="width:40px;height:40px;border-radius:50%;object-fit:cover;"
  onerror="this.style.display='none'; this.parentElement.innerHTML='👤';"
>
</div>

  <div class="creatorInfo">
     <h4><a href="/channel/${v.username}">${v.username}</a></h4>
    <p>Followers: 125</p>
    <p>Videos: 8</p>
  </div>
</div>

<p>Date: ${v.date}</p>

       <video controls data-video-id="${v.id}" class="videoPlayer">
        <source src="/uploads/${v.filename}">
    
      <p>Likes: ${v.likes}</p>
<p>Views: ${v.views || 0}</p>

      <form action="/like" method="POST">
        <input type="hidden" name="id" value="${v.id}">
        <button type="submit">Like</button>
      </form>
<h3>💬 Comments</h3>

<form action="/comment" method="POST">
  <input type="hidden" name="id" value="${v.id}">
  <input type="text" name="comment" placeholder="Write a comment..." required>
  <button type="submit">Post</button>
</form>

${
    comments.filter(c => c.videoId == v.id).length > 0
        ? comments.filter(c => c.videoId == v.id).map(c => `
            <p><strong>${c.username}:</strong> ${c.text}</p>
            <small>${c.time}</small>
        `).join('')
        : '<p>No comments yet.</p>'
}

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
<div class="hero">
  <h1>👁️ Twinzlore</h1>
  <p>Creepy twin stories, mystery videos, and viral horror clips.</p>

  ${req.session.user ? `
  <p class="welcome">Logged in as: ${req.session.user.username}</p>
  <a class="btn" href="/upload">⬆ Upload Video</a>
  <a class="btn secondary" href="/profile">👤 Profile</a>
  <a class="btn secondary" href="/notifications">🔔 Notifications</a>
  <a class="link" href="/logout">Logout</a>
` : `
  <a class="btn" href="/login">Login</a>
  <a class="btn secondary" href="/signup">Sign Up</a>
`}

 <form class="searchBox" method="GET" action="/">
    <input type="text" name="search" placeholder="Search Twinzlore videos">
    <button type="submit">Search Videos</button>
</form>

<form class="searchBox" method="GET" action="/users">
    <input type="text" name="search" placeholder="Search users">
    <button type="submit">Search Users</button>
</form>

<h2>🔥 Trending Now</h2>

${
  videos.length > 0
    ? (() => {
        const trending = [...videos].sort((a, b) => b.likes - a.likes)[0];

        return `
          <div class="card">
            <h3>👁️ ${trending.title}</h3>
            <p>${trending.description}</p>
             <p>Uploaded by: <a href="/channel/${trending.username}">${trending.username}</a></p>
            <p>❤️ Likes: ${trending.likes}</p>
<div class="videoPlayerCard">
  <video class="mainVideo" controls>
    <source src="/uploads/${trending.filename}" type="video/mp4">
    Your browser does not support the video tag.
  </video>

  <div class="videoActions">
    <button>❤️ ${trending.likes}</button>
    <button>💬 Comment</button>
    <button>🔗 Share</button>
  </div>
</div>
 
          </div>
        `;
      })()
    : '<div class="card"><p>No trending video yet.</p></div>'
}

<h2>🔥 Uploaded Videos</h2>
<div class="grid">
  ${videoHtml || '<p>No videos found. Upload the first Twinzlore video.</p>'}
</div>
  `));
});
app.get('/users', (req, res) => {
    const users = readJson(usersFile);
    const search = (req.query.search || '').toLowerCase();

    const results = users.filter(u =>
        u.username.toLowerCase().includes(search)
    );

    const usersHtml = results.length
        ? results.map(u => `
            <div class="card">
                <h3>👤 <a href="/channel/${u.username}">${u.username}</a></h3>
            </div>
        `).join('')
        : '<div class="card"><p>No users found.</p></div>';

    res.send(page('User Search', `
        <div class="hero">
            <h1>🔍 User Search</h1>
            <p>Find Twinzlore creators</p>
        </div>

        <form class="searchBox" method="GET" action="/users">
            <input type="text" name="search" placeholder="Search users">
            <button type="submit">Search</button>
        </form>

        ${usersHtml}

        <a class="btn" href="/">Back Home</a>
    `));
});
app.get('/edit-profile', (req, res) => {
  const username = req.query.username || '';
  const users = readJson(usersFile);
  const user = users.find(
  u => u.username.toLowerCase() === username.toLowerCase()
);

  if (!user) {
    return res.send(page('Edit Profile', `
      <div class="card">
        <h2>User not found</h2>
        <a class="btn" href="/">Back Home</a>
      </div>
    `));
  }

  res.send(page('Edit Profile', `
    <div class="hero">
      <h1>Edit Profile</h1>
      <p>Update your Twinzlore profile</p>
    </div>

    <div class="card">
      <form method="POST" action="/edit-profile" enctype="multipart/form-data">
        <input type="hidden" name="oldUsername" value="${user.username}">

        <label>Username</label>
        <input type="text" name="username" value="${user.username}" required>

        <label>Bio</label>
        <textarea name="bio" rows="4" placeholder="Tell people about yourself">${user.bio || ''}</textarea>
        <label>Profile Picture</label>
        <input type="file" name="avatar" accept="image/*">
        <button type="submit">Save Profile</button>
      </form>

      <br>
      <a class="btn" href="/channel/${user.username}">Back to Profile</a>
    </div>
  `));
});

app.post('/edit-profile', avatarUpload.single('avatar'), (req, res) => {
  const users = readJson(usersFile);
  const oldUsername = req.body.oldUsername;
  const newUsername = req.body.username;
  const bio = req.body.bio || '';
  

  const user = users.find(u => u.username === oldUsername);
  const avatar = req.file
  ? '/profile-pictures/' + req.file.filename
  : user.avatar;

  if (!user) {
    return res.send(page('Edit Profile', `
      <div class="card">
        <h2>User not found</h2>
        <a class="btn" href="/">Back Home</a>
      </div>
    `));
  }

  user.username = newUsername;
  user.bio = bio;
  user.avatar = avatar;

  saveJson(usersFile, users);

  res.redirect('/channel/' + newUsername);
});
app.get('/channel/:username', (req, res) => {
  const videos = readJson(videosFile);
  const username = req.params.username;

  const userVideos = videos.filter(v => v.username === username);
  const totalViews = userVideos.reduce(
  (sum, video) => sum + (video.views || 0),
  0
);

const totalLikes = userVideos.reduce(
  (sum, video) => sum + (video.likes || 0),
  0
);
  const channelVideos = userVideos.map(v => `
    <div class="card">
      <h2>${v.title}</h2>
      <p>${v.description}</p>
      <p>Date: ${v.date}</p>

      <video controls data-video-id="${v.id}">
        <source src="/uploads/${v.filename}">
      </video>

      <p>👀 Views: <span class="view-count" data-video-id="${v.id}">${v.views || 0}</span></p>
      <p>👍 Likes: ${v.likes}</p>
    </div>
  `).join('');
const users = readJson(usersFile);
const channelOwner = users.find(u => u.username === username);
const followerCount = channelOwner && channelOwner.followers ? channelOwner.followers.length : 0;
const isFollowing =
  channelOwner &&
  channelOwner.followers &&
  req.session.user &&
  channelOwner.followers.includes(req.session.user.username);
  res.send(page(`${username}'s Channel`, `
    <div class="hero">
    <img
  src="${channelOwner?.coverPhoto || '/cover-pictures/default-cover.png'}"
  alt="${username}'s cover photo"
  style="
    width: 100%;
    height: 260px;
    object-fit: contain;
    border-radius: 18px;
    margin-bottom: 20px;
  "
>
      <h1>
  ${
    channelOwner && channelOwner.avatar
      ? `<img src="${channelOwner.avatar}" style="width:100px;height:100px;border-radius:50%;object-fit:cover;border:3px solid white;vertical-align:middle;margin-right:15px;">`
      : `👤`
  }
  ${username}'s Channel
</h1>
      <p>${channelOwner?.bio || ''}</p>
      ${req.session.user && req.session.user.username.toLowerCase() === username.toLowerCase()
  ? `<a class="btn" href="/edit-profile?username=${username}">Edit Profile</a>`
  : ''
}
       <p>🎥 Total videos: ${userVideos.length}</p>
<p>👀 Total views: ${totalViews}</p>
<p>❤️ Total likes: ${totalLikes}</p>
 <p><a href="/channel/${username}/followers">Followers: ${followerCount}</a></p>
 <p><a href="/channel/${username}/following">Following: ${channelOwner && channelOwner.following ? channelOwner.following.length : 0}</a></p>
<form action="/follow" method="POST">
  <input type="hidden" name="username" value="${username}">
   <button type="submit">${isFollowing ? 'Following' : 'Follow'}</button>
</form>
       <a class="btn" href="/notifications">
  🔔 Notifications
</a>
    </div>

    ${channelVideos || '<p>No videos uploaded yet.</p>'}
  `));
});

app.get('/dashboard', (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login');
  }

  const username = req.session.user.username;
  const videos = readJson(videosFile);

  const userVideos = videos.filter(
    video => video.username === username
  );

  const totalVideos = userVideos.length;

  const totalViews = userVideos.reduce(
    (sum, video) => sum + Number(video.views || 0),
    0
  );

  const totalLikes = userVideos.reduce(
    (sum, video) => sum + Number(video.likes || 0),
    0
  );

  res.send(`
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${username}'s Creator Dashboard</title>

    <style>
      * {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        min-height: 100vh;
        font-family: Arial, sans-serif;
        color: white;
        background:
          radial-gradient(circle at top, #35102d 0%, #12000f 42%, #050005 100%);
      }

      .dashboard-container {
        width: min(1100px, 92%);
        margin: 0 auto;
        padding: 45px 0 70px;
      }

      .dashboard-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 20px;
        margin-bottom: 35px;
      }

      .dashboard-header h1 {
        margin: 0 0 8px;
        font-size: clamp(32px, 5vw, 52px);
        color: #ff28cf;
        text-shadow: 0 0 22px rgba(255, 40, 207, 0.5);
      }

      .dashboard-header p {
        margin: 0;
        color: #d4c2d0;
        font-size: 17px;
      }

      .back-button {
        display: inline-block;
        padding: 13px 22px;
        border: 1px solid #ff28cf;
        border-radius: 999px;
        color: white;
        text-decoration: none;
        background: rgba(255, 40, 207, 0.12);
        transition: 0.2s ease;
      }

      .back-button:hover {
        background: #ff28cf;
        transform: translateY(-2px);
      }

      .stats-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 22px;
        margin-bottom: 35px;
      }

      .stat-card {
        padding: 30px 24px;
        border: 1px solid rgba(255, 40, 207, 0.28);
        border-radius: 22px;
        text-align: center;
        background: rgba(255, 255, 255, 0.055);
        box-shadow: 0 14px 35px rgba(0, 0, 0, 0.3);
        backdrop-filter: blur(10px);
        transition: 0.2s ease;
      }

      .stat-card:hover {
        transform: translateY(-5px);
        border-color: #ff28cf;
      }

      .stat-icon {
        font-size: 36px;
        margin-bottom: 12px;
      }

      .stat-number {
        margin: 0;
        font-size: 42px;
        color: #ff28cf;
      }

      .stat-label {
        margin: 8px 0 0;
        color: #d8cbd5;
        font-size: 17px;
      }

      .action-section {
        padding: 30px;
        border-radius: 22px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.1);
      }

      .action-section h2 {
        margin-top: 0;
        font-size: 27px;
      }

      .action-buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 15px;
      }

      .action-button {
        display: inline-block;
        padding: 14px 24px;
        border-radius: 12px;
        color: white;
        text-decoration: none;
        font-weight: bold;
        background: linear-gradient(135deg, #ff28cf, #a000ff);
        box-shadow: 0 8px 22px rgba(255, 40, 207, 0.25);
        transition: 0.2s ease;
      }

      .action-button:hover {
        transform: translateY(-3px);
      }

      @media (max-width: 750px) {
        .dashboard-header {
          flex-direction: column;
          align-items: flex-start;
        }

        .stats-grid {
          grid-template-columns: 1fr;
        }

        .back-button {
          width: 100%;
          text-align: center;
        }

        .action-button {
          width: 100%;
          text-align: center;
        }
      }
    </style>
  </head>

  <body>
    <main class="dashboard-container">

      <header class="dashboard-header">
        <div>
          <h1>Creator Dashboard</h1>
          <p>Welcome back, ${username}. Here is how your channel is performing.</p>
        </div>

        <a class="back-button" href="/channel/${username}">
          ← Back to Channel
        </a>
      </header>

      <section class="stats-grid">

        <article class="stat-card">
          <div class="stat-icon">🎥</div>
          <h2 class="stat-number">${totalVideos}</h2>
          <p class="stat-label">Total Videos</p>
        </article>

        <article class="stat-card">
          <div class="stat-icon">👀</div>
          <h2 class="stat-number">${totalViews}</h2>
          <p class="stat-label">Total Views</p>
        </article>

        <article class="stat-card">
          <div class="stat-icon">❤️</div>
          <h2 class="stat-number">${totalLikes}</h2>
          <p class="stat-label">Total Likes</p>
        </article>

      </section>

      <section class="action-section">
        <h2>Quick Actions</h2>

        <div class="action-buttons">
          <a class="action-button" href="/upload">
            ＋ Upload New Video
          </a>

          <a class="action-button" href="/channel/${username}">
            🎬 View My Videos
          </a>

          <a class="action-button" href="/profile/edit">
            ✏️ Edit Profile
          </a>
        </div>
      </section>

    </main>
  </body>
  </html>
`);
});
app.get('/channel/:username/followers', (req, res) => {
  const username = req.params.username;
  const users = readJson(usersFile);

  const channelOwner = users.find(u => u.username === username);
  const followers = channelOwner && channelOwner.followers ? channelOwner.followers : [];

  const followersList = followers.length
    ?  followers.map(f => `<p>👤 <a href="/channel/${f}">${f}</a></p>`).join('')
    : '<p>No followers yet.</p>';

  res.send(page(`${username}'s Followers`, `
    <div class="hero">
      <h1>👁️ ${username}'s Followers</h1>
      <p>Total followers: ${followers.length}</p>

      <div class="card">
        ${followersList}
      </div>

      <a class="btn" href="/channel/${username}">Back to Channel</a>
      <a class="btn" href="/">Back Home</a>
    </div>
  `,req));
});
app.get('/channel/:username/following', (req, res) => {
  const username = req.params.username;
  const users = readJson(usersFile);

  const channelOwner = users.find(u => u.username === username);
  const following = channelOwner && channelOwner.following ? channelOwner.following : [];

  const followingList = following.length
    ? following.map(f => `<p>👤 <a href="/channel/${f}">${f}</a></p>`).join('')
    : '<p>Not following anyone yet.</p>';

  res.send(page(`${username}'s Following`, `
    <div class="hero">
      <h1>👁️ ${username}'s Following</h1>
      <p>Total following: ${following.length}</p>

      <div class="card">
        ${followingList}
      </div>

      <a class="btn" href="/channel/${username}">Back to Channel</a>
      <a class="btn" href="/">Back Home</a>
    </div>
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

  await pool.query(
  `INSERT INTO users (username, password, display_name)
   VALUES ($1, $2, $3)`,
  [req.body.username, hashedPassword, req.body.username]
);

   users.push({
  username: req.body.username,
  password: hashedPassword,
  followers: []
});

  saveJson(usersFile, users);
  res.redirect('/login');
});
app.get('/profile', requireLogin, (req, res) => {
  res.send(page('Profile Settings', `
    <h1>Profile Settings</h1>
    <h3>Username: ${req.session.user.username}</h3>
<p>Display Name: ${req.session.user.displayName || 'Not set'}</p>
<p>Bio: ${req.session.user.bio || 'No bio yet'}</p>

<form action="/profile/edit" method="POST" enctype="multipart/form-data">
  <input
    type="text"
    name="displayName"
    placeholder="Display Name"
    value="${req.session.user.displayName || ''}"
  >
  <br><br>

  <textarea
    name="bio"
    placeholder="Tell people about yourself"
    rows="4"
    cols="40"
  >${req.session.user.bio || ''}</textarea>

  <br><br>
<label>Profile Photo:</label><br>
<input type="file" name="avatar" accept="image/*">

<br><br>

<label>Cover Photo:</label><br>
<input type="file" name="cover" accept="image/*">

<br><br>

<button type="submit">Save Profile</button>
</form>

<hr>

${req.session.user.avatar ? `
  <img src="${req.session.user.avatar}" style="width:120px;height:120px;border-radius:50%;object-fit:cover;border:3px solid white;">
` : `
  <div style="width:120px;height:120px;border-radius:50%;background:#333;display:flex;align-items:center;justify-content:center;border:3px solid white;">
    No Photo
  </div>
`}
<br><br>

    <br>
    <a href="/">Back Home</a>
  `));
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
app.post('/profile/avatar', requireLogin, avatarUpload.single('avatar'), (req, res) => {
  const users = readJson(usersFile);

  const user = users.find(u => u.username === req.session.user.username);

  if (user && req.file) {
    const avatarPath = `/profile-pictures/${req.file.filename}`;

user.avatar = avatarPath;
req.session.user.avatar = avatarPath;
    saveJson(usersFile, users);
  }

  res.redirect('/profile');
});
app.post('/profile/cover', requireLogin, coverUpload.single('cover'), (req, res) => {
  const users = readJson(usersFile);

  const user = users.find(
    u => u.username === req.session.user.username
  );

  if (user && req.file) {
    const coverPath = `/cover-pictures/${req.file.filename}`;

    user.coverPhoto = coverPath;
    req.session.user.coverPhoto = coverPath;

    saveJson(usersFile, users);
  }

  res.redirect('/profile');
});
app.post('/profile/edit', requireLogin, profileUpload.fields([
  { name: 'avatar', maxCount: 1 },
  { name: 'cover', maxCount: 1 }
]), (req, res) => {
  const users = readJson(usersFile);

  const user = users.find(
    u => u.username === req.session.user.username
  );

  if (user) {
    user.displayName = req.body.displayName || '';
    user.bio = req.body.bio || '';
 if (req.files?.avatar?.length) {
    user.avatar = '/profile-pictures/' + req.files.avatar[0].filename;
    req.session.user.avatar = user.avatar;
}

if (req.files?.cover?.length) {
    user.coverPhoto = '/cover-pictures/' + req.files.cover[0].filename;
    req.session.user.coverPhoto = user.coverPhoto;
}

    req.session.user.displayName = user.displayName;
    req.session.user.bio = user.bio;

    saveJson(usersFile, users);
  }

  res.redirect('/profile');
});
app.post('/login', async (req, res) => {

const result = await pool.query(
  'SELECT * FROM users WHERE username = $1',
  [req.body.username]
);

const user = result.rows[0];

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

app.post(
  '/upload',
  requireLogin,
  upload.single('video'),
  async (req, res) => {
    try {
      // Keep saving to videos.json temporarily as a safety backup
      const videos = readJson(videosFile);

      const newVideo = {
        id: Date.now().toString(),
        filename: req.file.filename,
        title: req.body.title,
        description: req.body.description,
        username: req.session.user.username,
        likes: 0,
        comments: 0,
        views: 0,
        date: new Date().toLocaleString()
      };

      videos.push(newVideo);
      saveJson(videosFile, videos);

      // Save the same new video into PostgreSQL
      await pool.query(
        `INSERT INTO videos
          (filename, title, description, username, likes, comments, views)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          newVideo.filename,
          newVideo.title,
          newVideo.description,
          newVideo.username,
          newVideo.likes,
          newVideo.comments,
          newVideo.views
        ]
      );

      console.log('✅ Video saved to PostgreSQL');
      res.redirect('/');
    } catch (error) {
      console.error('❌ Video upload error:', error);
      res.status(500).send('Something went wrong while uploading the video.');
    }
  }
);

app.post('/like', requireLogin, (req, res) => {
  const videos = readJson(videosFile);
  const notifications = readJson(notificationsFile);
  const video = videos.find(v => v.id === req.body.id);

  if (video) {
    if (!video.likedBy) video.likedBy = [];

    const username = req.session.user.username;

    if (video.likedBy.includes(username)) {
      video.likedBy = video.likedBy.filter(name => name !== username);
    } else {
    video.likedBy.push(username);

    // Don't notify yourself
    if (video.username !== username) {
        notifications.unshift({
            id: Date.now(),
            username: video.username,
            message: `${username} liked your video.`,
            time: new Date().toLocaleString()
        });
    }
}

    video.likes = video.likedBy.length;
  }

  saveJson(videosFile, videos);
  saveJson(notificationsFile, notifications);
  res.redirect('/');
});
app.post('/view/:id', (req, res) => {
  const videos = readJson(videosFile);
  const video = videos.find(v => v.id == req.params.id);

  if (video) {
    video.views = (video.views || 0) + 1;
    saveJson(videosFile, videos);
  }

  res.json({ success: true, views: video ? video.views : 0 });
});
app.post('/comment', requireLogin, (req, res) => {
    const comments = readJson(commentsFile);

    comments.unshift({
        id: Date.now(),
        videoId: req.body.id,
        username: req.session.user.username,
        text: req.body.comment,
        time: new Date().toLocaleString()
    });

    saveJson(commentsFile, comments);
    res.redirect('/');
});
app.post('/follow', requireLogin, (req, res) => {
  const users = readJson(usersFile);

  const channelOwner = users.find(
    u => u.username === req.body.username
  );

  if (channelOwner) {
    if (!channelOwner.followers) channelOwner.followers = [];

    if (!channelOwner.followers.includes(req.session.user.username)) {
    channelOwner.followers.push(req.session.user.username);

    const currentUser = users.find(
        u => u.username === req.session.user.username
    );

    if (currentUser) {
        if (!currentUser.following) currentUser.following = [];

        if (!currentUser.following.includes(channelOwner.username)) {
            currentUser.following.push(channelOwner.username);
        }
        if (channelOwner.username !== req.session.user.username) {
    const notifications = readJson(notificationsFile);

    notifications.push({
        type: 'follow',
        from: req.session.user.username,
        to: channelOwner.username,
        time: Date.now()
    });

    saveJson(notificationsFile, notifications);
}
    }
} 

    saveJson(usersFile, users);
  }

  res.redirect('/channel/' + req.body.username);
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
app.get('/notifications', (req, res) => {
  const notifications = readJson(notificationsFile);

const notificationHtml = notifications
  .filter(n => n.username === req.session.user.username)
  .map(n => {
  if (n.type === 'follow') {
    return `
      <div class="card">
        <h3>👥 New follower</h3>
        <p><strong>${n.from}</strong> followed <strong>${n.to}</strong></p>
        <p>${new Date(n.time).toLocaleString()}</p>
      </div>
    `;
  }

  return `
    <div class="card">
      <h3>❤️ Like</h3>
      <p>${n.message}</p>
      <p>${n.time}</p>
    </div>
  `;
}).join('');

  res.send(page('Notifications', `
    <div class="hero">
      <h1>🔔 Notifications</h1>
      <a class="btn" href="/">Back Home</a>
    </div>

    ${notificationHtml || '<p>No notifications yet.</p>'}
  `));
});
app.listen(3000, () => {
  console.log('Server running on http://localhost:3000');
});