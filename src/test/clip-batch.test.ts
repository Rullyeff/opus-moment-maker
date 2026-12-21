import { describe, expect, it } from "vitest";
import {
  blobKey,
  buildClipZip,
  clipFileName,
  clipZip,
  createClipZipParts,
  freshBlob,
  putBlob,
  renderedCacheBytes,
  safeFileName,
  zipFileName,
} from "@/lib/clip-batch";
import { makeClips, type Clip } from "@/lib/clip-plan";

const clips = makeClips(0, 180, 3);
const src = "blob:video";
const keyFor = (source: string | null) => (i: number) => {
  const clip = clips[i];
  return clip ? blobKey(clip, source) : null;
};
const blob = (text: string) => new Blob([text], { type: "video/mp4" });

describe("Nama file hasil unduhan", () => {
  const clip = (title: string): Clip => ({ title, score: 90, start: 0, end: 45, topic: "Edukasi" });

  it("menamai hasil unduhan dengan judul klip dan ekstensi sesuai isinya", () => {
    expect(clipFileName(clip("Tips yang jarang diketahui"), 0, "video/mp4;codecs=avc1")).toBe("Tips yang jarang diketahui.mp4");
    expect(clipFileName(clip("Momen paling mengejutkan"), 9, "video/mp4")).toBe("Momen paling mengejutkan.mp4");
    expect(clipFileName(clip("Reaksi spontan penonton"), 2, "video/webm;codecs=vp9")).toBe("Reaksi spontan penonton.webm");
  });

  it("membersihkan judul yang tidak bisa dipakai sebagai nama file", () => {
    expect(safeFileName("  Tips/penonton: bagian 2?  ", 0)).toBe("Tips penonton bagian 2");
    expect(safeFileName("...", 3)).toBe("klip-04");
    expect(safeFileName("", 0)).toBe("klip-01");
    expect(safeFileName("x".repeat(120), 0)).toHaveLength(80);
    expect(clipFileName(clip("A/B:C"), 1, "video/mp4")).toBe("A B C.mp4");
  });

  it("menyimpan setiap klip di arsip dengan judulnya sendiri", () => {
    const zip = clipZip([
      { name: clipFileName(clip("Judul pertama"), 0, "video/mp4"), blob: blob("a") },
      { name: clipFileName(clip("Judul kedua"), 1, "video/mp4"), blob: blob("b") },
    ]);
    expect(Object.keys(zip.files)).toEqual(["Judul pertama.mp4", "Judul kedua.mp4"]);
  });

  it("menamai arsip semua klip", () => {
    expect(zipFileName("webinar")).toBe("webinar-klip.zip");
    expect(zipFileName("klip")).toBe("klip-klip.zip");
  });
});

describe("Isi arsip semua klip", () => {
  it("memecah arsip tanpa kehilangan klip dan membatasi jumlah file yang ditahan", async () => {
    const sizes: number[] = [];
    const names: string[] = [];
    const { default: JSZip } = await import("jszip");
    const archive = createClipZipParts(async (zip, part) => {
      expect(part).toBe(sizes.length + 1);
      sizes.push(zip.size);
      const contents = await JSZip.loadAsync(zip);
      expect(Object.keys(contents.files).length).toBeLessThanOrEqual(2);
      names.push(...Object.keys(contents.files));
    }, 1024, 2);
    for (let i = 0; i < 5; i++) await archive.add({ name: `klip-${i}.mp4`, blob: blob("a") });
    expect(await archive.finish()).toBe(3);
    expect(sizes).toHaveLength(3);
    expect(sizes.every((size) => size > 0)).toBe(true);
    expect(names).toEqual(["klip-0.mp4", "klip-1.mp4", "klip-2.mp4", "klip-3.mp4", "klip-4.mp4"]);
  });
  it("menyimpan setiap klip dengan namanya sendiri", () => {
    const zip = clipZip([
      { name: "webinar-klip-01.mp4", blob: blob("a") },
      { name: "webinar-klip-02.mp4", blob: blob("b") },
    ]);
    expect(Object.keys(zip.files)).toEqual(["webinar-klip-01.mp4", "webinar-klip-02.mp4"]);
  });

  it("tidak menimpa klip saat namanya sama", () => {
    const zip = clipZip([
      { name: "klip.mp4", blob: blob("a") },
      { name: "klip.mp4", blob: blob("b") },
      { name: "klip.mp4", blob: blob("c") },
    ]);
    expect(Object.keys(zip.files)).toEqual(["klip.mp4", "klip-2.mp4", "klip-3.mp4"]);
  });

  it("menghasilkan file zip yang berisi data", async () => {
    const zipBlob = await buildClipZip([
      { name: "webinar-klip-01.mp4", blob: blob("aaa") },
      { name: "webinar-klip-02.mp4", blob: blob("bbb") },
    ]);
    expect(zipBlob.size).toBeGreaterThan(0);
    expect(zipBlob.type).toBe("application/zip");
  });
});

describe("Klip yang sudah dibuat dipakai ulang", () => {
  it("menahan paling banyak dua hasil dan menolak cache yang melewati batas memori", () => {
    let rendered = putBlob({}, 0, blob("a"), keyFor(src));
    rendered = putBlob(rendered, 1, blob("b"), keyFor(src));
    rendered = putBlob(rendered, 2, blob("c"), keyFor(src));
    expect(Object.keys(rendered)).toEqual(["1", "2"]);
    const oversized = blob("big");
    Object.defineProperty(oversized, "size", { value: renderedCacheBytes + 1 });
    expect(putBlob({}, 0, oversized, keyFor(src))).toEqual({});
  });
  it("invalidates single and ZIP cached clips when replacement audio changes or is removed", () => {
    const clip = clips[0];
    if (!clip) throw new Error("Missing clip fixture");
    const rendered = { 0: { key: blobKey(clip, src, "blob:audio-a"), blob: blob("audio-a") } };
    expect(freshBlob(rendered, 0, clip, src, "blob:audio-a")).not.toBeNull();
    expect(freshBlob(rendered, 0, clip, src, "blob:audio-b")).toBeNull();
    expect(freshBlob(rendered, 0, clip, src)).toBeNull();
  });
  it("tidak memakai ulang hasil perekaman lama setelah renderer video diperbaiki", () => {
    const clip = clips[0];
    if (!clip) throw new Error("Missing clip fixture");
    const oldKey = JSON.stringify([src, clip.start, clip.end]);
    expect(freshBlob({ 0: { key: oldKey, blob: blob("old") } }, 0, clip, src)).toBeNull();
  });
  it("mengembalikan blob selama sumber dan isi klip tidak berubah", () => {
    const rendered = putBlob({}, 1, blob("x"), keyFor(src));
    expect(freshBlob(rendered, 1, clips[1], src)).not.toBeNull();
  });

  it("menganggap klip usang saat video sumber diganti", () => {
    const rendered = putBlob({}, 1, blob("x"), keyFor(src));
    expect(freshBlob(rendered, 1, clips[1], "blob:video-lain")).toBeNull();
  });

  it("membersihkan klip yang isinya sudah diedit", () => {
    const rendered = putBlob({}, 0, blob("x"), keyFor(src));
    const diedit = clips.map((c, i) => (i === 0 ? { ...c, end: c.end + 5 } : c));
    const keyLain = (i: number) => {
      const clip = diedit[i];
      return clip ? blobKey(clip, src) : null;
    };
    const hasil = putBlob(rendered, 1, blob("y"), keyLain);
    expect(Object.keys(hasil)).toEqual(["1"]);
  });

  it("menghapus klip dari simpanan saat blob dikosongkan", () => {
    const rendered = putBlob({}, 0, blob("x"), keyFor(src));
    expect(Object.keys(putBlob(rendered, 0, null, keyFor(src)))).toEqual([]);
  });
});
