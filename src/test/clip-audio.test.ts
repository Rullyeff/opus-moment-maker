import { describe, expect, it } from "vitest";
import { clipAudioTime, repeatAudioChannel, sliceAudioChannel } from "@/lib/clip-audio";
import { blobKey } from "@/lib/clip-batch";

describe("Uploaded clip audio", () => {
  it("starts uploaded audio at zero for each clip", () => {
    expect(clipAudioTime(45, 45, 10)).toBe(0);
    expect(clipAudioTime(47, 45, 10)).toBe(2);
  });
  it("loops shorter audio to fill the clip", () => {
    expect(clipAudioTime(58, 45, 10)).toBe(3);
    expect(Array.from(repeatAudioChannel(new Float32Array([0.5, -0.5]), 5))).toEqual([0.5, -0.5, 0.5, -0.5, 0.5]);
  });
  it("trims longer audio to the requested duration", () => {
    expect(Array.from(repeatAudioChannel(new Float32Array([1, 2, 3, 4]), 2))).toEqual([1, 2]);
  });
  it("rejects empty audio", () => {
    expect(() => repeatAudioChannel(new Float32Array(), 5)).toThrow("File audio kosong");
  });
  it("follows the source timeline instead of restarting speech at zero", () => {
    expect(clipAudioTime(47, 45, 100, "timeline")).toBe(47);
    expect(Array.from(sliceAudioChannel(new Float32Array([1, 2, 3, 4, 5]), 2, 2))).toEqual([3, 4]);
  });
  it("rejects a replacement that cannot cover the selected video segment", () => {
    expect(() => sliceAudioChannel(new Float32Array([1, 2, 3]), 3, 2)).toThrow("Audio pengganti lebih pendek");
  });
  it("tolerates one sample lost to browser resampling without shifting audio", () => {
    expect(Array.from(sliceAudioChannel(new Float32Array([1, 2, 3]), 2, 2))).toEqual([3, 0]);
  });
  it("does not reuse loop exports in timeline mode", () => {
    const clip = { start: 10, end: 15, title: "Title", score: 90, topic: "Topic" };
    expect(blobKey(clip, "video", "audio", "loop")).not.toBe(blobKey(clip, "video", "audio", "timeline"));
  });
});