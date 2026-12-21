import { describe, expect, it } from "vitest";
import { alignClipsToPauses, findSpeechPauses } from "@/lib/clip-pauses";
import { makeClips, type Clip } from "@/lib/clip-plan";

const clip: Clip = { title: "Nasihat", score: 90, topic: "Cerita", start: 0, end: 52 };

describe("Titik potong mengikuti jeda bicara", () => {
  it("sistem mencari jeda kuat lebih jauh dari 8 detik dan tetap maksimal 3 menit", () => {
    const planned = { ...clip, end: 120 };
    const result = alignClipsToPauses([planned], [{ start: 119.8, end: 120.2 }, { start: 143, end: 146 }, { start: 190, end: 194 }], [0, 300], "system")[0];
    expect(result?.end).toBe(144.5);
    expect(result && result.end - result.start).toBeLessThanOrEqual(180);
  });

  it("sistem tetap membatasi durasi saat tidak ada jeda atau hanya ada jeda di luar batas", () => {
    const planned = makeClips(0, 1800, 6, "system");
    for (const pauses of [[], [{ start: 1795, end: 1798 }]]) {
      const result = alignClipsToPauses(planned, pauses, [0, 1800], "system");
      expect(result.every((c) => c.end - c.start <= 180 && c.end - c.start >= 30)).toBe(true);
    }
  });
  it("membedakan jeda 300ms dari hening singkat dan bagian audio yang tidak dibaca", () => {
    expect(findSpeechPauses([
      { start: 0, end: 0.2, rms: 0 },
      { start: 0.2, end: 0.3, rms: 0.2 },
      { start: 1, end: 1.2, rms: 0.001 },
      { start: 1.2, end: 1.4, rms: 0.001 },
      { start: 2, end: 2.2, rms: 0 },
    ])).toEqual([{ start: 1, end: 1.4 }]);
  });

  it("mengakhiri klip pada jeda terdekat bukan target detik kaku", () => {
    expect(alignClipsToPauses([clip], [{ start: 54, end: 55 }], [0, 180], "auto-45-60")[0]?.end).toBe(54.5);
  });

  it("tidak memendekkan klip di bawah 45 atau melewati 60 pada mode 45–60", () => {
    expect(alignClipsToPauses([clip], [{ start: 43, end: 44 }, { start: 61, end: 62 }], [0, 180], "auto-45-60")).toEqual([clip]);
  });

  it("mode minimum 45 boleh melewati 60 untuk mencapai jeda", () => {
    const long = { ...clip, end: 60 };
    expect(alignClipsToPauses([long], [{ start: 64, end: 65 }], [0, 180], "auto-unlimited")[0]?.end).toBe(64.5);
  });

  it("mempertahankan durasi tetap dan seluruh titik di dalam bagian terpilih", () => {
    const fixed = { ...clip, start: 20, end: 80 };
    const result = alignClipsToPauses([fixed], [{ start: 83, end: 84 }], [10, 180], 60)[0];
    expect(result?.end).toBe(83.5);
    expect(result && result.end - result.start).toBe(60);
  });

  it("tanpa jeda tidak mengarang batas kalimat atau mengubah klip", () => {
    expect(alignClipsToPauses([clip], [], [0, 180], "auto")).toEqual([clip]);
  });

  it("klip maksimal berbagi batas jeda yang sama, tanpa merusak durasi dan urutan skor", () => {
    const planned = makeClips(0, 600, 0, "auto-45-60");
    const pauses = planned.map((c) => ({ start: c.end - 0.5, end: c.end + 1.5 }));
    const result = alignClipsToPauses(planned, pauses, [0, 600], "auto-45-60");
    expect(result.map((c) => c.score)).toEqual(planned.map((c) => c.score));
    expect(result.every((c) => c.end - c.start >= 45 && c.end - c.start <= 60 && c.start >= 0 && c.end <= 600)).toBe(true);
    const chronological = [...result].sort((a, b) => a.start - b.start);
    for (let i = 1; i < chronological.length; i++) expect(chronological[i]?.start).toBe(chronological[i - 1]?.end);
  });
});