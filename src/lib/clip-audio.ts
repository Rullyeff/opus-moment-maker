export type ClipAudioMode = "loop" | "timeline";

// Music loops from zero; a full-length replacement follows the source timeline.
export function clipAudioTime(videoTime: number, clipStart: number, audioDuration: number, mode: ClipAudioMode = "loop") {
  if (mode === "timeline") return Math.max(0, Math.min(videoTime, audioDuration));
  return audioDuration > 0 ? Math.max(0, videoTime - clipStart) % audioDuration : 0;
}

export function sliceAudioChannel(source: Float32Array, length: number, offset: number) {
  // Browser resampling can round an exact-duration file down by one sample.
  if (offset < 0 || offset >= source.length || offset + length > source.length + 1) throw new Error("Audio pengganti lebih pendek dari bagian video terpilih. Unggah audio lengkap atau pilih Musik berulang.");
  const result = new Float32Array(length);
  result.set(source.subarray(offset, offset + length));
  return result;
}

export function repeatAudioChannel(source: Float32Array, length: number) {
  if (!source.length || length <= 0) throw new Error("File audio kosong.");
  const result = new Float32Array(length);
  for (let offset = 0; offset < length; offset += source.length) {
    result.set(source.subarray(0, Math.min(source.length, length - offset)), offset);
  }
  return result;
}

export async function decodeUploadedAudio(data: ArrayBuffer) {
  const context = new AudioContext();
  try {
    const buffer = await context.decodeAudioData(data);
    if (!buffer.length || !Number.isFinite(buffer.duration)) throw new Error("File audio kosong.");
    return buffer;
  } catch {
    throw new Error("Audio tidak bisa dibaca. Coba file MP3, WAV, atau M4A lainnya.");
  } finally {
    await context.close();
  }
}

export async function replaceClipAudio(video: Blob, audio: AudioBuffer, duration: number, onProgress: (p: number) => void, sourceStart: number | null = null) {
  const { Input, BlobSource, ALL_FORMATS, Output, BufferTarget, Mp4OutputFormat, WebMOutputFormat, EncodedVideoPacketSource, EncodedPacketSink, AudioBufferSource } = await import("mediabunny");
  const isMp4 = video.type.includes("mp4");
  const input = new Input({ source: new BlobSource(video), formats: ALL_FORMATS });
  const target = new BufferTarget();
  const output = new Output({ target, format: isMp4 ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat() });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track?.codec) throw new Error("Gambar klip gagal dibuat.");
    const videoSource = new EncodedVideoPacketSource(track.codec);
    const audioSource = new AudioBufferSource({ codec: isMp4 ? "aac" : "opus", bitrate: 128_000 });
    const combined = new AudioBuffer({ length: Math.ceil(duration * audio.sampleRate), sampleRate: audio.sampleRate, numberOfChannels: Math.min(2, audio.numberOfChannels) });
    for (let c = 0; c < combined.numberOfChannels; c++) {
      const channel = audio.getChannelData(c);
      combined.copyToChannel(sourceStart === null ? repeatAudioChannel(channel, combined.length) : sliceAudioChannel(channel, combined.length, Math.round(sourceStart * audio.sampleRate)), c);
    }
    output.addVideoTrack(videoSource);
    output.addAudioTrack(audioSource);
    const decoderConfig = await track.getDecoderConfig();
    if (!decoderConfig) throw new Error("Gambar klip tidak bisa dibaca.");
    await output.start();
    await Promise.all([
      (async () => {
        for await (const packet of new EncodedPacketSink(track).packets()) {
          await videoSource.add(packet, { decoderConfig });
          onProgress(Math.min(0.99, packet.timestamp / duration));
        }
        videoSource.close();
      })(),
      (async () => { await audioSource.add(combined); audioSource.close(); })(),
    ]);
    await output.finalize();
    if (!target.buffer?.byteLength) throw new Error("Video dengan audio gagal dibuat.");
    return new Blob([target.buffer], { type: video.type });
  } catch (error) {
    await output.cancel();
    throw error;
  } finally {
    input.dispose();
  }
}