export const clipRendererVersion = 11;

export function clipExportProfile(hasAvc: boolean) {
  return hasAvc
    ? { container: "mp4", video: "avc", audio: "aac", mime: "video/mp4" } as const
    : { container: "webm", video: "vp8", audio: "opus", mime: "video/webm" } as const;
}

type ExportTrack = { type: "video" | "audio" | "subtitle" };

// Never save a conversion that loses source audio or video.
// Sources with no audio track are still valid.
export function clipExportTrackStatus(isValid: boolean, discardedTracks: readonly ExportTrack[]) {
  return {
    canExport: isValid && !discardedTracks.some(({ type }) => type === "video" || type === "audio"),
    audioDropped: discardedTracks.some(({ type }) => type === "audio"),
  };
}