import { longestFor, shortestFor, type Clip, type ClipDurationMode } from "./clip-plan";

export type QuietFrame = { start: number; end: number; rms: number };
export type SpeechPause = { start: number; end: number };

// Conservative silence detection: at least 300ms below -38 dB, with no missing audio in between.
export function findSpeechPauses(frames: QuietFrame[]): SpeechPause[] {
  const detector = createPauseDetector();
  frames.forEach(detector.add);
  return detector.finish();
}

function createPauseDetector() {
  const pauses: SpeechPause[] = [];
  let quiet: SpeechPause | null = null;
  const flush = () => {
    if (quiet && quiet.end - quiet.start >= 0.3 - 1e-6) pauses.push(quiet);
    quiet = null;
  };
  const add = (frame: QuietFrame) => {
    if (frame.rms > 0.0126) { flush(); return; }
    if (quiet && frame.start - quiet.end > 0.03) flush();
    if (!quiet) quiet = { start: frame.start, end: frame.end };
    else quiet.end = frame.end;
  };
  return { add, finish: () => { flush(); return pauses; } };
}

function nearestPause(target: number, lo: number, hi: number, pauses: SpeechPause[], system = false) {
  let best: number | null = null;
  let bestCost = Infinity;
  for (const pause of pauses) {
    // The middle of a pause leaves a little breathing room on both sides.
    const point = (pause.start + pause.end) / 2;
    if (point < lo || point > hi || Math.abs(point - target) > (system ? 180 : 8)) continue;
    // Longer silences are a stronger structural cue, not proof of a complete topic.
    const cost = Math.abs(point - target) - (system ? Math.min(pause.end - pause.start, 3) * 20 : 0);
    if (cost < bestCost) { best = point; bestCost = cost; }
  }
  return best;
}

export function alignClipsToPauses(clips: Clip[], pauses: SpeechPause[], range: [number, number], mode: ClipDurationMode): Clip[] {
  const ordered = [...clips].sort((a, b) => a.start - b.start);
  const aligned = new Map<Clip, Clip>();
  let previous: Clip | undefined;
  let previousOriginal: Clip | undefined;
  for (const [index, clip] of ordered.entries()) {
    const min = Math.min(shortestFor(mode), clip.end - clip.start);
    const max = longestFor(mode);
    const system = mode === "system";
    // Fixed-count clips stay inside their own allocation; maximum-count clips share cuts.
    const next = ordered[index + 1];
    const upper = system && next ? Math.min(range[1], next.start) : range[1];
    const lower = Math.max(range[0], previous?.end ?? range[0]);
    let start = Math.max(clip.start, lower);
    let end = clip.end;
    if (typeof mode === "number") {
      const length = clip.end - clip.start;
      const point = nearestPause(end, lower + length, range[1], pauses);
      if (point !== null) { end = point; start = point - length; }
    } else {
      if (previous && previousOriginal && Math.abs(clip.start - previousOriginal.end) < 1e-6) start = previous.end;
      const point = nearestPause(end, start + min, Math.min(upper, start + max), pauses, system);
      if (point !== null) end = point;
      const beginning = nearestPause(start, Math.max(lower, end - max), end - min, pauses, system);
      if (beginning !== null && !(previous && previousOriginal && Math.abs(clip.start - previousOriginal.end) < 1e-6)) start = beginning;
    }
    // A neighbour may have used the available slack; never return an invalid clip.
    const valid = start >= range[0] && end <= range[1] && end - start >= min - 1e-6 && end - start <= max + 1e-6;
    const result = valid ? { ...clip, start, end } : clip;
    aligned.set(clip, result);
    previous = result;
    previousOriginal = clip;
  }
  return clips.map((clip) => aligned.get(clip) ?? clip);
}

// Read only small windows around proposed cuts, releasing every decoded sample.
// Long videos must never be decoded into one whole-file AudioBuffer here.
export async function scanClipPauses(src: string, clips: Clip[], range: [number, number], progress: (p: number) => void, mode?: ClipDurationMode, file: Blob | null = null): Promise<SpeechPause[]> {
  const { Input, UrlSource, BlobSource, ALL_FORMATS, AudioSampleSink } = await import("mediabunny");
  // Read uploaded files directly in small slices, without the URL reader's 64 MiB cache.
  const input = new Input({ source: file ? new BlobSource(file, { maxCacheSize: 4 * 1024 * 1024 }) : new UrlSource(src, { maxCacheSize: 8 * 1024 * 1024 }), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) return [];
    if (track.codec === "ac3" || track.codec === "eac3") {
      const { registerAc3Decoder } = await import("@mediabunny/ac3");
      registerAc3Decoder();
    } else if (track.codec === "dts") {
      const { registerDtsDecoder } = await import("@mediabunny/dts");
      registerDtsDecoder();
    }
    const windows: [number, number][] = [];
    const points = clips.flatMap((clip) => [clip.start, clip.end]).sort((a, b) => a - b);
    for (const point of points) {
      const radius = mode === "system" ? 180 : 9;
      const lo = Math.max(range[0], point - radius);
      const hi = Math.min(range[1], point + radius);
      const last = windows[windows.length - 1];
      if (last && lo <= last[1]) last[1] = Math.max(last[1], hi);
      else windows.push([lo, hi]);
    }
    const total = windows.reduce((sum, [lo, hi]) => sum + hi - lo, 0);
    const sink = new AudioSampleSink(track);
    const pauses: SpeechPause[] = [];
    let done = 0;
    let reported = -1;
    for (const [lo, hi] of windows) {
      const detector = createPauseDetector();
      for await (const sample of sink.samples(lo, hi)) {
        try {
          const buffer = sample.toAudioBuffer();
          const size = Math.max(1, Math.round(buffer.sampleRate * 0.02));
          for (let offset = 0; offset < buffer.length; offset += size) {
            const limit = Math.min(offset + size, buffer.length);
            let sum = 0;
            for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
              const data = buffer.getChannelData(channel);
              for (let i = offset; i < limit; i++) sum += (data[i] ?? 0) ** 2;
            }
            const start = Math.max(lo, sample.timestamp + offset / buffer.sampleRate);
            const end = Math.min(hi, sample.timestamp + limit / buffer.sampleRate);
            if (end > start) detector.add({ start, end, rms: Math.sqrt(sum / ((limit - offset) * buffer.numberOfChannels)) });
          }
          const percent = Math.floor(100 * Math.min(1, (done + Math.max(0, Math.min(hi, sample.timestamp + sample.duration) - lo)) / total));
          if (percent > reported) { reported = percent; progress(percent / 100); }
        } finally { sample.close(); }
      }
      pauses.push(...detector.finish());
      done += hi - lo;
    }
    progress(1);
    return pauses;
  } finally { input.dispose(); }
}