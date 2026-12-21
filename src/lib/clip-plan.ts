export type Clip = {
  title: string;
  score: number;
  start: number;
  end: number;
  topic: string;
};

const titles: [string, string][] = [
  ["Apa hikmah yang sering kita lewatkan?", "Cerita"],
  ["Satu nasihat, sudahkah kita renungkan?", "Edukasi"],
  ["Sudahkah kita mengambil pelajarannya?", "Hiburan"],
  ["Pesan sederhana, bahan muhasabah kita", "Motivasi"],
  ["Apa yang bisa kita jadikan muhasabah?", "Edukasi"],
  ["Apa hikmah di balik bagian ini?", "Cerita"],
];

const scores = [87, 98, 76, 93, 81, 95];

export const clipCountChoices = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 50] as const;
export const defaultClipCount = 6;
export const maxClipCount = 200;
// Nilai jumlah klip 0 = "Maksimal": sebanyak mungkin klip sepanjang bagian terpilih.
export const maxCountChoice = 0;
export const clipCountLabel = (n: number) => (n === maxCountChoice ? "Maksimal (hampir seluruh video)" : `${n} klip`);

// Batas mode lama; mode otomatis tanpa batas memakai minimum tersendiri.
export const minClipDuration = 30;
export const maxClipDuration = 60;
export const clipDurationChoices = [30, "auto-unlimited", 60, "auto", "auto-45-60", "system"] as const;
export type ClipDurationMode = (typeof clipDurationChoices)[number];
export const defaultClipDurationMode: ClipDurationMode = "auto";

// Durasi yang dipakai mode "auto": selalu di dalam batas 30–60 detik.
const autoDurations = [45, 38, 52, 60, 30, 55];

// Batas mode "auto-45-60": variasi selalu di dalam rentang 45–60 detik.
const rangedMinDuration = 45;
const rangedMaxDuration = 60;
const rangedShares = [1, 0.5, 0.8, 0.3, 0.65, 0.4];

export const durationLabel = (mode: ClipDurationMode) =>
  mode === "system"
    ? "Ditentukan sistem (maks. 3 menit)"
    : mode === "auto-unlimited"
    ? "minimal 45 detik"
    : mode === "auto"
      ? `${minClipDuration}–${maxClipDuration} detik`
      : mode === "auto-45-60"
        ? `${rangedMinDuration}–${rangedMaxDuration} detik`
        : `${mode} detik`;

export const shortestFor = (mode: ClipDurationMode) =>
  mode === "system" ? 30 : mode === "auto-unlimited" ? 45 : mode === "auto" ? minClipDuration : mode === "auto-45-60" ? rangedMinDuration : mode;

export const longestFor = (mode: ClipDurationMode) =>
  mode === "system" ? 180 : mode === "auto-unlimited" ? Infinity : typeof mode === "number" ? mode : maxClipDuration;

// Mode yang tidak boleh menghasilkan klip di bawah minimumnya.
export const hasHardMinimum = (mode: ClipDurationMode) => mode === "system" || mode === "auto-unlimited" || mode === "auto-45-60";

// Mode yang panjang klipnya berbeda-beda.
export const isVariedMode = (mode: ClipDurationMode) => mode === "auto" || mode === "auto-45-60";

// Variasi panjang untuk mode "minimal 45 detik": selalu ≥45 detik, tak pernah melebihi jatah rentang.
const unlimitedShares = [1, 0.7, 0.9, 0.55, 0.8, 0.62];
const durationFor = (mode: ClipDurationMode, i: number, stride: number) => {
  if (mode === "system") return Math.min(180, 90 + 60 * (rangedShares[i % rangedShares.length] ?? 0.5));
  if (mode === "auto-unlimited") {
    return 45 + Math.max(stride - 45, 0) * (unlimitedShares[i % unlimitedShares.length] ?? 1);
  }
  if (mode === "auto-45-60") {
    const share = rangedShares[i % rangedShares.length] ?? 0.5;
    return rangedMinDuration + (rangedMaxDuration - rangedMinDuration) * share;
  }
  return mode === "auto" ? (autoDurations[i % autoDurations.length] ?? 45) : mode;
};

// Berapa klip yang muat di sebuah rentang tanpa turun di bawah batas terpendek.
export function maxClipsFor(span: number, mode: ClipDurationMode = defaultClipDurationMode) {
  const min = shortestFor(mode);
  if (hasHardMinimum(mode) && span < min) return 0;
  return Math.max(1, Math.floor(Math.max(span, 0) / min) || 1);
}

// Unlimited mode uses the available span per clip, with a strict 45-second minimum.
// Legacy modes retain their existing duration and short-range behavior.
export function makeClips(
  start: number,
  end: number,
  count: number = defaultClipCount,
  mode: ClipDurationMode = defaultClipDurationMode,
): Clip[] {
  const wanted = count === maxCountChoice ? maxClipCount : Math.max(1, Math.min(maxClipCount, Math.round(count) || 1));
  const span = Math.max(end - start, 1);
  if (hasHardMinimum(mode) && end - start < shortestFor(mode)) return [];
  if (count === maxCountChoice && (isVariedMode(mode) || mode === "auto-unlimited" || mode === "system")) {
    return planBackToBack(start, end, mode);
  }
  const n = Math.max(1, Math.min(wanted, maxClipsFor(span, mode)));
  const stride = span / n;
  const clips: Clip[] = [];
  for (let i = 0; i < n; i++) {
    const k = i % titles.length;
    const cycle = Math.floor(i / titles.length);
    const [title, topic] = titles[k] ?? ["Klip baru", "Cerita"];
    const dur = Math.min(durationFor(mode, i, stride), stride);
    const s = start + i * stride + (stride - dur) / 2;
    clips.push({
      title: cycle === 0 ? title : `${title} bagian ${cycle + 1}`,
      topic,
      score: Math.max(60, (scores[k] ?? 70) - cycle * 2),
      start: s,
      end: s + dur,
    });
  }
  return clips.sort((a, b) => b.score - a.score);
}

const makeClip = (i: number, s: number, dur: number): Clip => {
  const k = i % titles.length;
  const cycle = Math.floor(i / titles.length);
  const [title, topic] = titles[k] ?? ["Klip baru", "Cerita"];
  return { title: cycle === 0 ? title : `${title} bagian ${cycle + 1}`, topic, score: Math.max(60, (scores[k] ?? 70) - cycle * 2), start: s, end: s + dur };
};

// "Maksimal" in varied modes: lay clips back-to-back with varied lengths so durations
// stay varied instead of collapsing to the shortest length that maximises the count.
const maxModeStride = 75;
function planBackToBack(start: number, end: number, mode: ClipDurationMode): Clip[] {
  const min = shortestFor(mode);
  const clips: Clip[] = [];
  let t = start;
  for (let i = 0; i < maxClipCount && end - t >= min; i++) {
    const remaining = end - t;
    const want = durationFor(mode, i, maxModeStride);
    // Absorb a leftover shorter than the minimum into this clip when it is the last.
    const cap = longestFor(mode);
    const dur = Math.min(remaining - want < min ? remaining : want, cap);
    clips.push(makeClip(i, t, dur));
    t += dur;
  }
  return clips.sort((a, b) => b.score - a.score);
}
