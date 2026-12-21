import { describe, expect, it } from "vitest";
import {
  clipDurationChoices,
  defaultClipCount,
  defaultClipDurationMode,
  durationLabel,
  makeClips,
  maxClipCount,
  maxClipDuration,
  maxClipsFor,
  minClipDuration,
  type Clip,
} from "@/lib/clip-plan";
import { maxCountChoice } from "@/lib/clip-plan";

const dur = (c: Clip) => c.end - c.start;

describe("Jumlah klip yang dihasilkan", () => {
  it("membuat tepat sejumlah klip yang dipilih", () => {
    expect(makeClips(0, 1800, 1)).toHaveLength(1);
    expect(makeClips(0, 1800, 3)).toHaveLength(3);
    expect(makeClips(0, 1800, 10)).toHaveLength(10);
  });

  it("memakai jumlah bawaan 6 ketika tidak dipilih", () => {
    expect(defaultClipCount).toBe(6);
    expect(makeClips(0, 1800)).toHaveLength(6);
  });

  it("mengurutkan klip dari skor tertinggi", () => {
    expect(makeClips(0, 1800, 6).map((c) => c.score)).toEqual([98, 95, 93, 87, 81, 76]);
  });

  it("membuat sampai 50 klip", () => {
    expect(maxClipCount).toBe(200);
    expect(makeClips(0, 3000, 50)).toHaveLength(50);
    expect(makeClips(0, 3000, 20)).toHaveLength(20);
  });

  it("memotong ke batas maksimum saat minta lebih dari itu", () => {
    expect(makeClips(0, 12000, 999)).toHaveLength(200);
  });

  it("membedakan judul saat jumlah klip melebihi daftar judul", () => {
    const clips = makeClips(0, 3000, 50);
    expect(new Set(clips.map((c) => c.title)).size).toBe(50);
  });
});

describe("Durasi setiap klip", () => {
  it("menawarkan pilihan 30, 45, 60 detik, variasi 30–60 dan variasi 45–60", () => {
    expect(clipDurationChoices).toEqual([30, "auto-unlimited", 60, "auto", "auto-45-60", "system"]);
    expect(durationLabel("auto-unlimited")).toBe("minimal 45 detik");
    expect(defaultClipDurationMode).toBe("auto");
    expect(durationLabel("auto")).toBe("30–60 detik");
    expect(durationLabel("auto-45-60")).toBe("45–60 detik");
  });

  it("memakai durasi 30–60 detik untuk setiap klip", () => {
    for (const clips of [makeClips(0, 1800, 6), makeClips(0, 3000, 50), makeClips(0, 600, 10)]) {
      expect(clips.every((c) => dur(c) >= minClipDuration && dur(c) <= maxClipDuration)).toBe(true);
    }
  });

  it("membuat setiap klip tepat 30 detik saat 30 dipilih", () => {
    const clips = makeClips(0, 600, 10, 30);
    expect(clips).toHaveLength(10);
    expect(clips.every((c) => Math.abs(dur(c) - 30) < 1e-9)).toBe(true);
  });

  it("membuat setiap klip tepat 60 detik saat 60 dipilih", () => {
    const clips = makeClips(0, 600, 10, 60);
    expect(clips).toHaveLength(10);
    expect(clips.every((c) => Math.abs(dur(c) - 60) < 1e-9)).toBe(true);
  });

  it("menutup seluruh rentang saat durasi pas dengan bagiannya", () => {
    const clips = makeClips(0, 180, 4, "auto-unlimited");
    expect(Math.min(...clips.map((c) => c.start))).toBe(0);
    expect(Math.max(...clips.map((c) => c.end))).toBe(180);
    expect(clips.every((c) => Math.abs(dur(c) - 45) < 1e-9)).toBe(true);
  });

  it("memakai durasi berbeda-beda saat mode variasi", () => {
    const clips = makeClips(0, 1800, 6, "auto");
    expect(new Set(clips.map((c) => Math.round(dur(c)))).size).toBeGreaterThan(1);
  });

  it("tidak menaruh klip di luar rentang terpilih", () => {
    const clips = makeClips(30, 930, 12);
    expect(clips.every((c) => c.start >= 30 && c.end <= 930)).toBe(true);
  });
});

describe("Bagian video yang terlalu pendek", () => {
  it("mengurangi jumlah klip agar tetap minimal 30 detik", () => {
    expect(maxClipsFor(180, "auto")).toBe(6);
    expect(maxClipsFor(180, 60)).toBe(3);
    const clips = makeClips(0, 100, 10);
    expect(clips).toHaveLength(3);
    expect(clips.every((c) => dur(c) >= minClipDuration)).toBe(true);
  });

  it("tetap membuat satu klip saat rentang kurang dari 30 detik", () => {
    const clips = makeClips(0, 20, 6);
    expect(clips).toHaveLength(1);
    expect(clips[0]?.start).toBe(0);
    expect(clips[0]?.end).toBe(20);
  });
});

describe("Durasi variasi 45–60 detik", () => {
  it("menjaga setiap klip di dalam 45–60 detik dan berbeda-beda", () => {
    for (const clips of [makeClips(0, 1800, 6, "auto-45-60"), makeClips(0, 3000, 50, "auto-45-60"), makeClips(0, 600, 10, "auto-45-60")]) {
      expect(clips.every((c) => dur(c) >= 45 && dur(c) <= 60)).toBe(true);
    }
    expect(new Set(makeClips(0, 1800, 6, "auto-45-60").map((c) => Math.round(dur(c)))).size).toBeGreaterThan(1);
  });

  it("mengurangi jumlah klip agar tetap minimal 45 detik", () => {
    expect(maxClipsFor(180, "auto-45-60")).toBe(4);
    const clips = makeClips(0, 100, 10, "auto-45-60");
    expect(clips).toHaveLength(2);
    expect(clips.every((c) => dur(c) >= 45 && dur(c) <= 60)).toBe(true);
  });

  it("tidak membuat klip saat rentang kurang dari 45 detik", () => {
    expect(maxClipsFor(44, "auto-45-60")).toBe(0);
    expect(makeClips(0, 44, 6, "auto-45-60")).toEqual([]);
    expect(makeClips(0, 45, 6, "auto-45-60").map(dur)).toEqual([45]);
  });

  it("tidak menaruh klip di luar rentang terpilih", () => {
    const clips = makeClips(30, 930, 12, "auto-45-60");
    expect(clips.every((c) => c.start >= 30 && c.end <= 930)).toBe(true);
  });
});

describe("Durasi otomatis minimal 45 detik tanpa batas maksimum", () => {
  it("menjaga minimum 45 detik dan mengurangi jumlah sesuai rentang", () => {
    const clips = makeClips(10, 145, 10, "auto-unlimited");
    expect(maxClipsFor(135, "auto-unlimited")).toBe(3);
    expect(clips).toHaveLength(3);
    expect(clips.map(dur)).toEqual([45, 45, 45]);
  });

  it("menentukan durasi dari rentang tanpa batas 60 detik atau batas tetap lain", () => {
    for (const span of [1800, 36000]) {
      const clips = makeClips(30, 30 + span, 6, "auto-unlimited");
      expect(clips).toHaveLength(6);
      expect(clips.every((c) => dur(c) >= 45 && dur(c) <= span / 6 + 1e-9)).toBe(true);
      expect(Math.max(...clips.map(dur))).toBeGreaterThan(60);
      expect(new Set(clips.map((c) => Math.round(dur(c)))).size).toBeGreaterThan(1);
      expect(clips.every((c) => c.start >= 30 && c.end <= 30 + span)).toBe(true);
    }
  });

  it("tidak membuat klip di bawah 45 detik pada mode baru", () => {
    expect(maxClipsFor(44, "auto-unlimited")).toBe(0);
    expect(makeClips(0, 44, 6, "auto-unlimited")).toEqual([]);
    expect(makeClips(0, 45, 6, "auto-unlimited").map(dur)).toEqual([45]);
  });
});

describe("jumlah klip maksimal", () => {
  it("sistem menawarkan durasi bervariasi lebih dari satu menit, tidak melebihi tiga menit", () => {
    expect(durationLabel("system")).toBe("Ditentukan sistem (maks. 3 menit)");
    for (const count of [1, 6, 50, maxCountChoice]) {
      const clips = makeClips(10, 3610, count, "system");
      expect(clips.length).toBeGreaterThan(0);
      expect(clips.every((c) => dur(c) >= 30 && dur(c) <= 180 && c.start >= 10 && c.end <= 3610)).toBe(true);
    }
    const clips = makeClips(0, 1800, 6, "system");
    expect(clips.some((c) => dur(c) > 60)).toBe(true);
    expect(new Set(clips.map(dur)).size).toBeGreaterThan(1);
  });
  it("memotong hampir seluruh video dengan klip sebanyak mungkin", () => {
    const clips = makeClips(0, 600, maxCountChoice, 60);
    expect(clips.length).toBe(10);
    const covered = clips.reduce((t, c) => t + (c.end - c.start), 0);
    expect(covered).toBeGreaterThanOrEqual(590);
  });
});

describe("jumlah klip maksimal dengan durasi bervariasi", () => {
  for (const [mode, lo, hi] of [["auto-45-60", 45, 60], ["auto", 30, 60], ["auto-unlimited", 45, Infinity]] as const) {
    it(`${mode}: durasi tetap bervariasi dan menutup hampir seluruh video`, () => {
      const clips = makeClips(0, 1620, maxCountChoice, mode);
      const durs = clips.map((c) => Math.round(c.end - c.start));
      expect(new Set(durs).size).toBeGreaterThan(2);
      for (const d of durs) { expect(d).toBeGreaterThanOrEqual(lo); expect(d).toBeLessThanOrEqual(hi); }
      expect(durs.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(1620 - 60);
    });
  }
});
