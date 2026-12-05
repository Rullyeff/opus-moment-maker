import { describe, expect, it } from "vitest";
import { clipExportProfile, clipExportTrackStatus } from "@/lib/clip-export-profile";

describe("Compatible clip export", () => {
  it("uses H264 and AAC for MP4 rather than VP9 and Opus in an MP4 container", () => {
    expect(clipExportProfile(true)).toEqual({ container: "mp4", video: "avc", audio: "aac", mime: "video/mp4" });
  });
  it("uses a correctly named WebM fallback when H264 encoding is unavailable", () => {
    expect(clipExportProfile(false)).toEqual({ container: "webm", video: "vp8", audio: "opus", mime: "video/webm" });
  });
});

describe("Penanganan trek yang tidak didukung", () => {
  it("menolak menyimpan klip ketika suara sumber dibuang", () => {
    expect(clipExportTrackStatus(true, [{ type: "audio" }])).toEqual({ canExport: false, audioDropped: true });
  });

  it("menolak hasil ketika trek video dibuang", () => {
    expect(clipExportTrackStatus(true, [{ type: "video" }, { type: "audio" }])).toEqual({ canExport: false, audioDropped: true });
  });

  it("menolak hasil ketika konversi tidak memiliki cukup trek", () => {
    expect(clipExportTrackStatus(false, [])).toEqual({ canExport: false, audioDropped: false });
  });

  it("tidak memberi peringatan audio untuk video yang memang tanpa suara", () => {
    expect(clipExportTrackStatus(true, [])).toEqual({ canExport: true, audioDropped: false });
  });
});