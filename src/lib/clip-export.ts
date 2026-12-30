import { clipExportProfile, clipExportTrackStatus } from "./clip-export-profile";
import { decodeUploadedAudio, replaceClipAudio, type ClipAudioMode } from "./clip-audio";
import { enqueueClipExport } from "./clip-export-queue";
import { releaseClipPreviews } from "./video-playback";
import { enforceClipDuration } from "./clip-export-limit";

export type ClipExportResult = { blob: Blob; audioDropped: boolean };

export function exportClip(src: string, start: number, end: number, onProgress: (p: number) => void, audioSrc: string | null = null, audioMode: ClipAudioMode = "loop", onStart: () => void = () => {}): Promise<ClipExportResult> {
  return enqueueClipExport(() => performExport(src, start, end, onProgress, audioSrc, audioMode), () => { releaseClipPreviews(); onStart(); });
}

async function performExport(src: string, start: number, end: number, onProgress: (p: number) => void, audioSrc: string | null, audioMode: ClipAudioMode): Promise<ClipExportResult> {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) throw new Error("Durasi klip tidak valid.");
  if (end - start > 180) throw new Error("Pembahasan melebihi 3 menit. Pilih pembahasan lain; klip tidak dipotong paksa.");
  try {
    return await renderClip(src, start, end, onProgress, audioSrc, "no-preference", audioMode);
  } catch (error) {
    if (!isDecodingError(error) && !isEncodingError(error)) throw error;
    // Recreate the entire conversion: a failed decoder/encoder cannot be reused.
    // Software encoding also accepts frame formats that some hardware encoders reject.
    onProgress(0);
    try {
      return await renderClip(src, start, end, onProgress, audioSrc, "prefer-software", audioMode);
    } catch (retryError) {
      if (isDecodingError(retryError)) {
        throw new Error("Bagian video ini gagal dibaca meski sudah dicoba ulang. Coba unggah ulang video MP4 (H.264) atau pilih bagian lain. Klip tidak disimpan agar gambar dan suara tidak rusak.");
      }
      if (isEncodingError(retryError)) {
        throw new Error("Format gambar video ini tidak cocok dengan encoder browser, bahkan setelah dicoba ulang. Simpan ulang video sebagai MP4 (H.264) biasa, lalu unggah kembali. Klip tidak disimpan agar hasilnya tidak rusak.");
      }
      throw retryError;
    }
  }
}

// Decoding a whole file per clip (and per parallel encoder) exhausts tab memory,
// so each audio file is decoded once and shared by every clip export.
const audioCache = new Map<string, Promise<AudioBuffer>>();
function decodedAudio(url: string) {
  let pending = audioCache.get(url);
  if (!pending) {
    pending = fetch(url).then((r) => r.arrayBuffer()).then(decodeUploadedAudio);
    pending.catch(() => audioCache.delete(url));
    audioCache.set(url, pending);
    while (audioCache.size > 2) audioCache.delete(audioCache.keys().next().value as string);
  }
  return pending;
}

function isDecodingError(error: unknown) {
  return error instanceof Error && /decoding error|decoder.*(?:failed|error)|failed to decode/i.test(error.message);
}

function isEncodingError(error: unknown) {
  return error instanceof Error && /encoding error|unexpected frame format/i.test(error.message);
}

async function renderClip(src: string, start: number, end: number, onProgress: (p: number) => void, audioSrc: string | null, hardwareAcceleration: "no-preference" | "prefer-software", audioMode: ClipAudioMode): Promise<ClipExportResult> {
  const { Input, UrlSource, ALL_FORMATS, Output, BufferTarget, Mp4OutputFormat, WebMOutputFormat, Conversion, canEncodeVideo, canEncodeAudio } = await import("mediabunny");
  const profile = clipExportProfile(await canEncodeVideo("avc", { width: 720, height: 1280, bitrate: 3_000_000 }));
  if (profile.container === "mp4" && !(await canEncodeAudio("aac"))) {
    const { registerAacEncoder } = await import("@mediabunny/aac-encoder");
    registerAacEncoder();
  }
  let uploadedAudio = audioSrc ? await decodedAudio(audioSrc) : null;
  let recoveredSourceAudio = false;
  const input = new Input({ source: new UrlSource(src), formats: ALL_FORMATS });
  const target = new BufferTarget();
  const output = new Output({ target, format: profile.container === "mp4" ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat() });
  let conversion: Awaited<ReturnType<typeof Conversion.init>> | null = null;
  try {
    const audioTrack = uploadedAudio ? null : await input.getPrimaryAudioTrack();
    if (audioTrack && (audioTrack.codec === "aac" || audioTrack.codec === null)) {
      try {
        const config = await audioTrack.getDecoderConfig();
        if (!config) throw new Error("Missing source audio decoder configuration");
      } catch (error) {
        if (!(error instanceof Error) || !/AAC description must be at least 2 bytes long|Missing source audio decoder configuration/i.test(error.message)) throw error;
        // Let the browser decode the original container; never invent AAC metadata
        // or substitute music when the source descriptor is incomplete.
        try {
          uploadedAudio = await decodedAudio(src);
          recoveredSourceAudio = true;
        } catch {
          throw new Error("Informasi suara AAC pada video ini rusak dan suaranya belum bisa dipulihkan. Klip tidak disimpan tanpa suara. Simpan ulang video asli sebagai MP4 (H.264/AAC), lalu unggah kembali.");
        }
      }
    }
    if (audioTrack?.codec === "ac3" || audioTrack?.codec === "eac3") {
      const { registerAc3Decoder } = await import("@mediabunny/ac3");
      registerAc3Decoder();
    } else if (audioTrack?.codec === "dts") {
      const { registerDtsDecoder } = await import("@mediabunny/dts");
      registerDtsDecoder();
    }
    // Decode/encode on media timestamps, never screen refresh or live playback.
    conversion = await Conversion.init({
      input, output, tracks: "primary", trim: { start, end }, copy: false, showWarnings: false,
      video: {
        codec: profile.video, width: 720, height: 1280, fit: "cover", frameRate: 30,
        hardwareAcceleration,
        bitrate: 3_000_000, keyFrameInterval: 1, allowTransformationMetadata: false,
      },
      audio: uploadedAudio ? { discard: true } : { codec: profile.audio, sampleRate: 48000, numberOfChannels: 2, bitrate: 128_000 },
    });
    const trackStatus = clipExportTrackStatus(conversion.isValid, conversion.discardedTracks.filter(({ track }) => !uploadedAudio || track.type !== "audio").map(({ track }) => ({ type: track.type })));
    if (trackStatus.audioDropped) throw new Error("Suara video ini belum bisa diproses. Klip tidak disimpan agar suaranya tidak hilang. Coba unggah MP4 dengan audio AAC.");
    if (!trackStatus.canExport) throw new Error("Format gambar video ini belum didukung. Coba video MP4 (H.264) di Chrome atau Edge terbaru.");
    conversion.onProgress = (p) => onProgress(Math.min(0.99, p) * (uploadedAudio ? 0.8 : 1));
    await conversion.execute();
    if (!target.buffer?.byteLength) throw new Error("File video gagal dibuat.");
    let blob = new Blob([target.buffer], { type: profile.mime });
    if (uploadedAudio) {
      const report = (p: number) => onProgress(0.8 + p * 0.19);
      blob = recoveredSourceAudio || audioMode === "timeline"
        ? await replaceClipAudio(blob, uploadedAudio, end - start, report, start)
        : await replaceClipAudio(blob, uploadedAudio, end - start, report);
    }
    // The encoder may add a partial final frame; never let padding exceed 3 minutes.
    if (end - start > 179.9) blob = await enforceClipDuration(blob, 180);
    onProgress(1);
    return { blob, audioDropped: trackStatus.audioDropped };
  } catch (error) {
    // Cleanup must not mask the decoder error needed by the retry policy.
    try { await conversion?.cancel(); } catch { /* Preserve the original failure. */ }
    throw error;
  } finally {
    input.dispose();
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
