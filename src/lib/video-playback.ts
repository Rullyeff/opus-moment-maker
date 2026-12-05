export function pauseOtherVideos(active: HTMLVideoElement | null = null) {
  document.querySelectorAll("video").forEach((video) => { if (video !== active) video.pause(); });
}