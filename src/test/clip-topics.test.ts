import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Blob as NativeBlob } from "node:buffer";
import { planSpeechUnits, selectCompleteTopics, type TopicSection, type TranscriptUnit } from "@/lib/clip-topics";
import { pcmWav } from "@/lib/clip-transcript-audio";

const units: TranscriptUnit[] = Array.from({ length: 12 }, (_, i) => ({ start: i * 30, end: (i + 1) * 30, startSafe: true, endSafe: true, text: `Ucapan bagian ${i}.` }));
const section = (first: number, last: number, extra: Partial<TopicSection> = {}): TopicSection => ({ first, last, title: `Pembahasan ${first}`, topic: "Nasihat", complete: true, confidence: 0.95, ...extra });
beforeEach(() => vi.stubGlobal("Blob", NativeBlob));
afterEach(() => vi.unstubAllGlobals());

describe("Pemilihan mengutamakan pembahasan utuh", () => {
  it("mengurangi permintaan 50 klip menjadi dua pembahasan utuh tanpa menyamakan durasi", () => {
    const clips = selectCompleteTopics([section(0, 1), section(2, 5)], units, [0, 360], 50, "system");
    expect(clips).toHaveLength(2);
    expect(clips.map((c) => c.end - c.start)).toEqual([60, 120]);
    expect(clips.map((c) => [c.start, c.end])).toEqual([[0, 60], [60, 180]]);
  });
  it("menerima tepat 180 detik tetapi melewati pembahasan 210 detik tanpa memangkasnya", () => {
    expect(selectCompleteTopics([section(0, 5)], units, [0, 360], 50, "system")[0]?.end).toBe(180);
    expect(selectCompleteTopics([section(0, 6)], units, [0, 360], 50, "system")).toEqual([]);
  });
  it("membatasi setiap pilihan durasi maksimal 3 menit termasuk minimal 45 detik", () => {
    for (const mode of [30, 60, "auto", "auto-45-60", "auto-unlimited", "system"] as const) {
      expect(selectCompleteTopics([section(0, 6)], units, [0, 360], 50, mode)).toEqual([]);
    }
  });
  it("melewati penjelasan yang belum selesai atau keyakinannya rendah, tanpa rencana pengganti", () => {
    expect(selectCompleteTopics([section(0, 2, { complete: false }), section(3, 4, { confidence: 0.79 })], units, [0, 360], 50, "system")).toEqual([]);
    expect(selectCompleteTopics([], units, [0, 360], 50, "system")).toEqual([]);
  });
  it("tidak mengisi jumlah dengan duplikasi atau klip bertumpuk", () => {
    const clips = selectCompleteTopics([section(0, 2), section(0, 2), section(1, 3), section(4, 5)], units, [0, 360], 0, "system");
    expect(clips.map((c) => [c.start, c.end])).toEqual([[0, 90], [120, 180]]);
    expect(selectCompleteTopics([section(0, 2), section(4, 5)], units, [0, 360], 1, "system")).toHaveLength(1);
  });
  it("mempertahankan minimum 45 detik dan batas bagian terpilih", () => {
    expect(selectCompleteTopics([section(0, 0)], units, [0, 360], 50, "auto-unlimited")).toEqual([]);
    expect(selectCompleteTopics([section(0, 1)], units, [10, 360], 50, "system")).toEqual([]);
  });
  it("menjaga batas pilihan lama tanpa memotong pembahasan yang terlalu panjang", () => {
    expect(selectCompleteTopics([section(0, 1)], units, [0, 360], 50, "auto-45-60")).toHaveLength(1);
    expect(selectCompleteTopics([section(0, 2)], units, [0, 360], 50, "auto-45-60")).toEqual([]);
    expect(selectCompleteTopics([section(0, 2)], units, [0, 360], 50, "system")).toHaveLength(1);
  });
  it("menolak awal/akhir di tengah ucapan, transkrip hilang dan indeks karangan", () => {
    expect(selectCompleteTopics([section(0, 1)], units.map((u, i) => i === 1 ? { ...u, endSafe: false } : u), [0, 360], 50, "system")).toEqual([]);
    expect(selectCompleteTopics([section(0, 1)], units.map((u, i) => i === 0 ? { ...u, startSafe: false } : u), [0, 360], 50, "system")).toEqual([]);
    expect(selectCompleteTopics([section(0, 1)], units.map((u, i) => i === 1 ? { ...u, text: "" } : u), [0, 360], 50, "system")).toEqual([]);
    expect(selectCompleteTopics([section(0, 99), section(-1, 3), section(0.5, 3)], units, [0, 360], 50, "system")).toEqual([]);
  });
});

describe("Pembacaan transkrip tetap ringan", () => {
  it("membuat unit kecil pada jeda tanpa membaginya berdasarkan jumlah klip", () => {
    const result = planSpeechUnits([{ start: 19, end: 21 }, { start: 44, end: 46 }], [0, 65], 65);
    expect(result.map((u) => [u.start, u.end])).toEqual([[0, 20], [20, 45], [45, 65]]);
    expect(result.every((u) => u.startSafe && u.endSafe && u.end - u.start <= 30)).toBe(true);
  });
  it("tidak menganggap batas 30 detik atau rentang buatan sebagai jeda", () => {
    const result = planSpeechUnits([], [10, 70], 100);
    expect(result.map((u) => [u.startSafe, u.endSafe])).toEqual([[false, false], [false, false]]);
  });
  it("menghasilkan WAV mono 16 kHz dengan jumlah sampel dan ukuran yang benar", async () => {
    const blob = pcmWav(new Int16Array([32767, -32768, 0]));
    const view = new DataView(await blob.arrayBuffer());
    expect(blob.type).toBe("audio/wav");
    expect(blob.size).toBe(50);
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getInt16(44, true)).toBe(32767);
    expect(view.getInt16(46, true)).toBe(-32768);
  });
});