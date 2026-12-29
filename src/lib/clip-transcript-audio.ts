import type { SpeechUnit } from "./clip-topics";

export function pcmWav(samples: Int16Array, rate = 16000): Blob {
  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(bytes);
  const label = (offset: number, text: string) => [...text].forEach((ch, i) => view.setUint8(offset + i, ch.charCodeAt(0)));
  label(0, "RIFF"); view.setUint32(4, bytes.byteLength - 8, true); label(8, "WAVE"); label(12, "fmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); label(36, "data"); view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, samples[i] ?? 0, true);
  return new Blob([bytes], { type: "audio/wav" });
}

// One <=30-second mono buffer at a time. Never decode the uploaded container
// into a whole-file AudioBuffer or retain audio after its transcription finishes.
export async function* readTranscriptAudio(src: string, file: Blob | null, units: SpeechUnit[]) {
  const { Input, BlobSource, UrlSource, ALL_FORMATS, AudioSampleSink } = await import("mediabunny");
  const input = new Input({ source: file ? new BlobSource(file, { maxCacheSize: 4 * 1024 * 1024 }) : new UrlSource(src, { maxCacheSize: 8 * 1024 * 1024 }), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error("Video tidak memiliki suara pembicaraan untuk dianalisis.");
    if (track.codec === "ac3" || track.codec === "eac3") { const { registerAc3Decoder } = await import("@mediabunny/ac3"); registerAc3Decoder(); }
    else if (track.codec === "dts") { const { registerDtsDecoder } = await import("@mediabunny/dts"); registerDtsDecoder(); }
    const sink = new AudioSampleSink(track);
    for (const unit of units) {
      const rate = 16000;
      const pcm = new Int16Array(Math.ceil((unit.end - unit.start) * rate));
      let covered = 0;
      for await (const sample of sink.samples(unit.start, unit.end)) {
        try {
          const buffer = sample.toAudioBuffer();
          const lo = Math.max(unit.start, sample.timestamp);
          const hi = Math.min(unit.end, sample.timestamp + sample.duration);
          covered += Math.max(0, hi - lo);
          const channels = Array.from({ length: buffer.numberOfChannels }, (_, ch) => buffer.getChannelData(ch));
          for (let i = Math.max(0, Math.ceil((lo - unit.start) * rate)); i < Math.min(pcm.length, Math.floor((hi - unit.start) * rate)); i++) {
            const offset = (unit.start + i / rate - sample.timestamp) * buffer.sampleRate;
            const begin = Math.max(0, Math.floor(offset));
            const end = Math.min(buffer.length, Math.max(begin + 1, Math.floor(offset + buffer.sampleRate / rate)));
            let sum = 0;
            for (const data of channels) for (let j = begin; j < end; j++) sum += data[j] ?? 0;
            const value = Math.max(-1, Math.min(1, sum / Math.max(1, (end - begin) * channels.length)));
            pcm[i] = Math.round(value * (value < 0 ? 32768 : 32767));
          }
        } finally { sample.close(); }
      }
      if (covered < (unit.end - unit.start) * 0.95) throw new Error("Suara asli tidak terbaca lengkap. Klip tidak dibuat agar penjelasan tidak terpotong.");
      yield { unit, wav: pcmWav(pcm) };
    }
  } finally { input.dispose(); }
}

export async function audioBase64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  return btoa(binary);
}