console.log("Twinzlore app.js loaded!");

document.querySelectorAll("video").forEach(video => {

    video.addEventListener("play", async () => {

        const videoId = video.dataset.videoId;

        if (!videoId) return;

        try {

           const response = await fetch(`/view/${videoId}`, {
    method: "POST"
});

const data = await response.json();

const viewCount = document.querySelector(
    `.view-count[data-video-id="${videoId}"]`
);

if (viewCount) {
    viewCount.textContent = data.views;
}

console.log("View added:", videoId);

        } catch (err) {
            console.error(err);
        }

    });

});