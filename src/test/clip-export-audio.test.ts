import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  codec: "ac3" as string | null,
  discarded: [] as { track: { type: string } }[],
  decoder: vi.fn(),
  dtsDecoder: vi.fn(),
  execute: vi.fn(),
  dispose: vi.fn(),
  cancel: vi.fn(),
  init: vi.fn(),
  decodeAudio: vi.fn(),
  replaceAudio: vi.fn(),
  audioConfig: vi.fn(),
}));

vi.mock("@/lib/clip-audio", () => ({ decodeUploadedAudio: mocks.decodeAudio, replaceClipAudio: mocks.replaceAudio }));
vi.mock("@mediabunny/ac3", () => ({ registerAc3Decoder: mocks.decoder }));
vi.mock("@mediabunny/dts", () => ({ registerDtsDecoder: mocks.dtsDecoder }));
vi.mock("mediabunny", () => ({
  Input: class {
    getPrimaryAudioTrack = async () => mocks.codec ? { codec: mocks.codec, getDecoderConfig: mocks.audioConfig } : null;
    dispose = mocks.dispose;
  },
  UrlSource: class {},
  ALL_FORMATS: [],
  Output: class {},
  BufferTarget: class { buffer = new Uint8Array([1, 2]).buffer; },
  Mp4OutputFormat: class {},
  WebMOutputFormat: class {},
  canEncodeVideo: async () => true,
  canEncodeAudio: async () => true,
  Conversion: { init: mocks.init },
}));

import { exportClip } from "@/lib/clip-export";

describe("Source audio preservation in shared clip export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.execute.mockReset();
    mocks.cancel.mockReset();
    mocks.audioConfig.mockReset();
    mocks.audioConfig.mockResolvedValue({ codec: "mp4a.40.2" });
    mocks.codec = "ac3";
    mocks.discarded = [];
    mocks.decodeAudio.mockResolvedValue({ duration: 3 });
    mocks.replaceAudio.mockResolvedValue(new Blob(["replacement"], { type: "video/mp4" }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ arrayBuffer: async () => new ArrayBuffer(2) }));
    mocks.init.mockImplementation(async () => ({
      isValid: true,
      discardedTracks: mocks.discarded,
      execute: mocks.execute,
      cancel: mocks.cancel,
    }));
    Object.defineProperty(document, "fonts", { configurable: true, value: { ready: Promise.resolve() } });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as CanvasRenderingContext2D);
  });

  it.each(["ac3", "eac3"])("loads the %s decoder before conversion and preserves audio", async (codec) => {
    mocks.codec = codec;
    const result = await exportClip("blob:source", 0, 5, vi.fn());
    expect(mocks.decoder).toHaveBeenCalledOnce();
    const decoderOrder = mocks.decoder.mock.invocationCallOrder[0];
    const initOrder = mocks.init.mock.invocationCallOrder[0];
    expect(decoderOrder).toBeDefined();
    expect(initOrder).toBeDefined();
    if (decoderOrder === undefined || initOrder === undefined) throw new Error("Missing decoder/conversion call");
    expect(decoderOrder).toBeLessThan(initOrder);
    expect(mocks.execute).toHaveBeenCalledOnce();
    expect(result.audioDropped).toBe(false);
  });

  it("menolak ekspor pembahasan di atas tiga menit sebelum membuka encoder", async () => {
    await expect(exportClip("blob:source", 10, 190.01, vi.fn())).rejects.toThrow("Pembahasan melebihi 3 menit");
    expect(mocks.init).not.toHaveBeenCalled();
  });

  it("refuses to create a silent download when source audio is discarded", async () => {
    mocks.discarded = [{ track: { type: "audio" } }];
    await expect(exportClip("blob:source", 0, 5, vi.fn())).rejects.toThrow("Suara video");
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(mocks.cancel).toHaveBeenCalledOnce();
    expect(mocks.dispose).toHaveBeenCalledOnce();
  });

  it("registers the DTS decoder before conversion and keeps the audio", async () => {
    mocks.codec = "dts";
    const result = await exportClip("blob:dts-source", 10, 15, vi.fn());
    expect(mocks.dtsDecoder).toHaveBeenCalledOnce();
    expect(mocks.decoder).not.toHaveBeenCalled();
    const decoderOrder = mocks.dtsDecoder.mock.invocationCallOrder[0];
    const initOrder = mocks.init.mock.invocationCallOrder[0];
    if (decoderOrder === undefined || initOrder === undefined) throw new Error("Missing decoder/conversion call");
    expect(decoderOrder).toBeLessThan(initOrder);
    expect(mocks.execute).toHaveBeenCalledOnce();
    expect(result.audioDropped).toBe(false);
  });

  it("still rejects DTS audio if the registered decoder cannot preserve it", async () => {
    mocks.codec = "dts";
    mocks.discarded = [{ track: { type: "audio" } }];
    await expect(exportClip("blob:dts-source", 10, 15, vi.fn())).rejects.toThrow("Suara video");
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(mocks.dispose).toHaveBeenCalledOnce();
  });

  it.each(["aac", null])("keeps existing handling for source codec %s", async (codec) => {
    mocks.codec = codec;
    const result = await exportClip("blob:source", 0, 5, vi.fn());
    expect(mocks.decoder).not.toHaveBeenCalled();
    expect(mocks.execute).toHaveBeenCalledOnce();
    expect(result.audioDropped).toBe(false);
  });

  it("replaces original audio through the same renderer with the exact clip duration", async () => {
    mocks.discarded = [{ track: { type: "audio" } }];
    const result = await exportClip("blob:source", 10, 15, vi.fn(), "blob:uploaded-audio");
    expect(fetch).toHaveBeenCalledWith("blob:uploaded-audio");
    expect(mocks.init).toHaveBeenCalledWith(expect.objectContaining({ audio: { discard: true } }));
    expect(mocks.replaceAudio).toHaveBeenCalledWith(expect.any(Blob), { duration: 3 }, 5, expect.any(Function));
    expect(result.blob).toBe(await mocks.replaceAudio.mock.results[0]?.value);
    expect(result.audioDropped).toBe(false);
    expect(mocks.decoder).not.toHaveBeenCalled();
  });

  it("does not produce a silent file if replacement audio cannot be decoded", async () => {
    mocks.decodeAudio.mockRejectedValue(new Error("Audio tidak bisa dibaca"));
    await expect(exportClip("blob:source", 0, 5, vi.fn(), "blob:invalid-audio")).rejects.toThrow("Audio tidak bisa dibaca");
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(mocks.replaceAudio).not.toHaveBeenCalled();
  });

  it("retries a decoding failure with a fresh software conversion and preserves replacement audio", async () => {
    mocks.execute.mockRejectedValueOnce(new Error("Decoding error")).mockResolvedValueOnce(undefined);
    const progress = vi.fn();
    const result = await exportClip("blob:source", 10, 15, progress, "blob:uploaded-audio");
    expect(mocks.init).toHaveBeenCalledTimes(2);
    expect(mocks.init).toHaveBeenNthCalledWith(1, expect.objectContaining({ video: expect.objectContaining({ hardwareAcceleration: "no-preference" }) }));
    expect(mocks.init).toHaveBeenNthCalledWith(2, expect.objectContaining({ video: expect.objectContaining({ hardwareAcceleration: "prefer-software" }), audio: { discard: true } }));
    expect(mocks.dispose).toHaveBeenCalledTimes(2);
    expect(mocks.replaceAudio).toHaveBeenCalledOnce();
    expect(mocks.replaceAudio).toHaveBeenCalledWith(expect.any(Blob), { duration: 3 }, 5, expect.any(Function));
    expect(progress).toHaveBeenLastCalledWith(1);
    expect(result.audioDropped).toBe(false);
  });

  it("stops after one retry when the source remains undecodable", async () => {
    mocks.execute.mockRejectedValue(new Error("Decoding error"));
    await expect(exportClip("blob:broken", 0, 5, vi.fn())).rejects.toThrow("Bagian video ini gagal dibaca");
    expect(mocks.execute).toHaveBeenCalledTimes(2);
    expect(mocks.dispose).toHaveBeenCalledTimes(2);
    expect(mocks.replaceAudio).not.toHaveBeenCalled();
  });

  it("retries an unexpected frame format with a fresh software encoder", async () => {
    mocks.execute.mockRejectedValueOnce(new Error("Encoding error. (Unexpected frame format.)")).mockResolvedValueOnce(undefined);
    const progress = vi.fn();
    await expect(exportClip("blob:unusual-frame", 10, 15, progress)).resolves.toHaveProperty("audioDropped", false);
    expect(mocks.init).toHaveBeenCalledTimes(2);
    expect(mocks.init).toHaveBeenNthCalledWith(1, expect.objectContaining({ video: expect.objectContaining({ hardwareAcceleration: "no-preference" }) }));
    expect(mocks.init).toHaveBeenNthCalledWith(2, expect.objectContaining({ video: expect.objectContaining({ hardwareAcceleration: "prefer-software" }) }));
    expect(mocks.dispose).toHaveBeenCalledTimes(2);
    expect(progress).toHaveBeenLastCalledWith(1);
  });

  it("does not save a damaged clip when the software encoder also rejects the frame format", async () => {
    mocks.execute.mockRejectedValue(new Error("Encoding error. (Unexpected frame format.)"));
    await expect(exportClip("blob:unsupported-frame", 0, 5, vi.fn())).rejects.toThrow("Format gambar video ini tidak cocok");
    expect(mocks.execute).toHaveBeenCalledTimes(2);
    expect(mocks.dispose).toHaveBeenCalledTimes(2);
  });

  it("preserves the decoding failure if cancellation also fails", async () => {
    mocks.execute.mockRejectedValueOnce(new Error("Decoding error")).mockResolvedValueOnce(undefined);
    mocks.cancel.mockRejectedValue(new Error("Already closed"));
    await expect(exportClip("blob:source", 0, 5, vi.fn())).resolves.toHaveProperty("audioDropped", false);
    expect(mocks.execute).toHaveBeenCalledTimes(2);
  });

  it("does not retry unrelated export failures", async () => {
    mocks.execute.mockRejectedValueOnce(new Error("Encoder unavailable"));
    await expect(exportClip("blob:source", 0, 5, vi.fn())).rejects.toThrow("Encoder unavailable");
    expect(mocks.init).toHaveBeenCalledOnce();
  });
  it("passes the source start to timeline audio remuxing", async () => {
    await exportClip("blob:source", 10, 15, vi.fn(), "blob:uploaded-audio", "timeline");
    expect(mocks.replaceAudio).toHaveBeenCalledWith(expect.any(Blob), { duration: 3 }, 5, expect.any(Function), 10);
  });
  it("recovers malformed AAC from the original video and preserves the selected audio segment", async () => {
    mocks.codec = "aac";
    mocks.audioConfig.mockRejectedValue(new TypeError("AAC description must be at least 2 bytes long."));
    mocks.discarded = [{ track: { type: "audio" } }];
    const result = await exportClip("blob:original", 10, 15, vi.fn());
    expect(fetch).toHaveBeenCalledWith("blob:original");
    expect(mocks.decodeAudio).toHaveBeenCalledOnce();
    expect(mocks.init).toHaveBeenCalledWith(expect.objectContaining({ audio: { discard: true } }));
    expect(mocks.replaceAudio).toHaveBeenCalledWith(expect.any(Blob), { duration: 3 }, 5, expect.any(Function), 10);
    expect(result.audioDropped).toBe(false);
  });
  it("never saves a silent clip when browser recovery of malformed AAC also fails", async () => {
    mocks.codec = "aac";
    mocks.audioConfig.mockRejectedValue(new TypeError("AAC description must be at least 2 bytes long."));
    mocks.decodeAudio.mockRejectedValue(new Error("Cannot decode"));
    await expect(exportClip("blob:original-broken", 10, 15, vi.fn())).rejects.toThrow("Informasi suara AAC");
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(mocks.replaceAudio).not.toHaveBeenCalled();
    expect(mocks.dispose).toHaveBeenCalledOnce();
  });
  it("does not apply source AAC recovery when replacement audio is explicitly selected", async () => {
    mocks.codec = "aac";
    await exportClip("blob:original", 10, 15, vi.fn(), "blob:music");
    expect(mocks.audioConfig).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalledWith("blob:original");
  });
  it("decodes replacement audio once for all clips to avoid running out of memory", async () => {
    await exportClip("blob:source", 0, 5, vi.fn(), "blob:shared-music");
    await exportClip("blob:source", 5, 10, vi.fn(), "blob:shared-music");
    expect(mocks.decodeAudio).toHaveBeenCalledOnce();
    expect(mocks.replaceAudio).toHaveBeenCalledTimes(2);
  });
});
