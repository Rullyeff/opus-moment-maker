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
export const maxClipCount = 50;

// Batas mode lama; mode otomatis tanpa batas memakai minimum tersendiri.
export const minClipDuration = 30;
export const maxClipDuration = 60;
export const clipDurationChoices = [30, "auto-unlimited", 60, "auto"] as const;
export type ClipDurationMode = (typeof clipDurationChoices)[number];
export const defaultClipDurationMode: ClipDurationMode = "auto";

// Durasi yang dipakai mode "auto": selalu di dalam batas 30–60 detik.
const autoDurations = [45, 38, 52, 60, 30, 55];

export const durationLabel = (mode: ClipDurationMode) =>
  mode === "auto-unlimited" ? "minimal 45 detik" : mode === "auto" ? `${minClipDuration}–${maxClipDuration} detik` : `${mode} detik`;

export const shortestFor = (mode: ClipDurationMode) => (mode === "auto-unlimited" ? 45 : mode === "auto" ? minClipDuration : mode);

// Variasi panjang untuk mode "minimal 45 detik": selalu ≥45 detik, tak pernah melebihi jatah rentang.
const unlimitedShares = [1, 0.7, 0.9, 0.55, 0.8, 0.62];
const durationFor = (mode: ClipDurationMode, i: number, stride: number) =>
  mode === "auto-unlimited" ? 45 + Math.max(stride - 45, 0) * (unlimitedShares[i % unlimitedShares.length] ?? 1) : mode === "auto" ? (autoDurations[i % autoDurations.length] ?? 45) : mode;

// Berapa klip yang muat di sebuah rentang tanpa turun di bawah batas terpendek.
export function maxClipsFor(span: number, mode: ClipDurationMode = defaultClipDurationMode) {
  const min = shortestFor(mode);
  if (mode === "auto-unlimited" && span < min) return 0;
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
  const wanted = Math.max(1, Math.min(maxClipCount, Math.round(count) || 1));
  const span = Math.max(end - start, 1);
  if (mode === "auto-unlimited" && end - start < shortestFor(mode)) return [];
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
