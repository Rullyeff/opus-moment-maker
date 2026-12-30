export function boundedPacketDuration(timestamp: number, duration: number, limit: number): number {
  return Math.max(0, Math.min(duration, limit - timestamp));
}

// Encoders pad their last video/audio packet. Re-mux only if that padding
// crosses the hard limit; keep encoded data and sound, without another encode.
export async function enforceClipDuration(blob: Blob, limit: number): Promise<Blob> {
  const { Input, BlobSource, ALL_FORMATS, Output, BufferTarget, Mp4OutputFormat, WebMOutputFormat, EncodedPacketSink, EncodedVideoPacketSource, EncodedAudioPacketSource } = await import("mediabunny");
  const input = new Input({ source: new BlobSource(blob, { maxCacheSize: 4 * 1024 * 1024 }), formats: ALL_FORMATS });
  let output: InstanceType<typeof Output> | null = null;
  try {
    if (await input.computeDuration() <= limit) return blob;
    const video = await input.getPrimaryVideoTrack();
    const audio = await input.getPrimaryAudioTrack();
    if (!video?.codec || (audio && !audio.codec)) throw new Error("Batas durasi hasil tidak dapat dipastikan. Klip tidak disimpan.");
    const target = new BufferTarget();
    output = new Output({ target, format: blob.type.includes("mp4") ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat() });
    const videoSource = new EncodedVideoPacketSource(video.codec);
    output.addVideoTrack(videoSource);
    const audioSource = audio?.codec ? new EncodedAudioPacketSource(audio.codec) : null;
    if (audioSource) output.addAudioTrack(audioSource);
    await output.start();
    await Promise.all([
      (async () => {
        const decoderConfig = await video.getDecoderConfig();
        if (!decoderConfig) throw new Error("Gambar hasil tidak dapat dibaca.");
        for await (const packet of new EncodedPacketSink(video).packets()) {
          const duration = boundedPacketDuration(packet.timestamp, packet.duration, limit);
          if (duration > 0) await videoSource.add(packet.clone({ duration }), { decoderConfig });
        }
        videoSource.close();
      })(),
      (async () => {
        if (!audio || !audioSource) return;
        const decoderConfig = await audio.getDecoderConfig();
        if (!decoderConfig) throw new Error("Suara hasil tidak dapat dibaca.");
        for await (const packet of new EncodedPacketSink(audio).packets()) {
          const duration = boundedPacketDuration(packet.timestamp, packet.duration, limit);
          if (duration > 0) await audioSource.add(packet.clone({ duration }), { decoderConfig });
        }
        audioSource.close();
      })(),
    ]);
    await output.finalize();
    if (!target.buffer?.byteLength) throw new Error("File video gagal dibatasi.");
    const bounded = new Blob([target.buffer], { type: blob.type });
    const check = new Input({ source: new BlobSource(bounded, { maxCacheSize: 4 * 1024 * 1024 }), formats: ALL_FORMATS });
    try {
      if (await check.computeDuration() > limit + 0.000001) throw new Error("Hasil melewati 3 menit. Klip tidak disimpan.");
    } finally { check.dispose(); }
    return bounded;
  } catch (error) {
    try { await output?.cancel(); } catch { /* Preserve the original error. */ }
    throw error;
  } finally { input.dispose(); }
}