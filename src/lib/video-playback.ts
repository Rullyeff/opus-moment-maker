export function pauseOtherVideos(active: HTMLVideoElement | null = null) {
  document.querySelectorAll("video").forEach((video) => { if (video !== active) video.pause(); });
}

// Release decoders, not just playback: paused videos can retain large frame buffers.
export const clipPreviewEvent = "clipnova:preview";
export function releaseClipPreviews(active: HTMLElement | null = null) {
  document.dispatchEvent(new CustomEvent(clipPreviewEvent, { detail: active }));
}