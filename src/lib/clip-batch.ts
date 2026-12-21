import JSZip from "jszip";
import type { Clip } from "./clip-plan";
import { clipRendererVersion } from "./clip-export-profile";
import type { ClipAudioMode } from "./clip-audio";

export type RenderedEntry = { key: string; blob: Blob };
export type RenderedMap = Record<number, RenderedEntry>;
export const renderedCacheBytes = 48 * 1024 * 1024;

// Signature of everything that changes a clip's rendered output.
export const blobKey = (clip: Clip, src: string | null, audioSrc: string | null = null, audioMode: ClipAudioMode = "loop") =>
  JSON.stringify([clipRendererVersion, src, clip.start, clip.end, audioSrc, audioMode]);

// Blob only counts when it was rendered from the exact same inputs.
export function freshBlob(
  rendered: RenderedMap,
  index: number,
  clip: Clip | undefined,
  src: string | null,
  audioSrc: string | null = null,
  audioMode: ClipAudioMode = "loop",
): Blob | null {
  const entry = rendered[index];
  if (!entry || !clip) return null;
  return entry.key === blobKey(clip, src, audioSrc, audioMode) ? entry.blob : null;
}

// Stores a blob and drops every entry whose clip no longer matches its key.
export function putBlob(
  rendered: RenderedMap,
  index: number,
  blob: Blob | null,
  keyFor: (index: number) => string | null,
): RenderedMap {
  const next: RenderedMap = {};
  for (const [k, entry] of Object.entries(rendered)) {
    const i = Number(k);
    if (!blob && i === index) continue;
    const key = keyFor(i);
    if (key && entry.key === key) next[i] = entry;
  }
  const key = keyFor(index);
  if (blob && key) next[index] = { key, blob };
  const bounded: RenderedMap = {};
  let bytes = 0;
  // Keep the latest requested file first; evicted clips can always be rendered again.
  const order = [index, ...Object.keys(next).map(Number).filter((i) => i !== index).reverse()];
  for (const i of order) {
    const entry = next[i];
    if (!entry || Object.keys(bounded).length >= 2 || bytes + entry.blob.size > renderedCacheBytes) continue;
    bounded[i] = entry;
    bytes += entry.blob.size;
  }
  return bounded;
}

export const clipExt = (type: string) => (type.includes("mp4") ? "mp4" : "webm");

// A clip file carries its own title: strip what no file system accepts and keep it short.
export const safeFileName = (title: string, index: number) => {
  const cleaned = title
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s]+/, "")
    .slice(0, 80)
    .replace(/[.\s]+$/, "");
  return cleaned || `klip-${String(index + 1).padStart(2, "0")}`;
};

export const clipFileName = (clip: Clip, index: number, type: string) =>
  `${safeFileName(clip.title, index)}.${clipExt(type)}`;

export const zipFileName = (base: string) => `${base}-klip.zip`;

// Unique entry names: a duplicate would silently overwrite the earlier file.
export function clipZip(files: { name: string; blob: Blob }[]): JSZip {
  const zip = new JSZip();
  const used = new Set<string>();
  for (const file of files) {
    const dot = file.name.lastIndexOf(".");
    const stem = dot > 0 ? file.name.slice(0, dot) : file.name;
    const ext = dot > 0 ? file.name.slice(dot) : "";
    let name = file.name;
    let n = 2;
    while (used.has(name)) {
      name = `${stem}-${n}${ext}`;
      n += 1;
    }
    used.add(name);
    zip.file(name, file.blob);
  }
  return zip;
}

export async function buildClipZip(files: { name: string; blob: Blob }[]): Promise<Blob> {
  return clipZip(files).generateAsync({ type: "blob", compression: "STORE" });
}

// Flush small archives while rendering, instead of retaining the whole video's exports.
export function createClipZipParts(onPart: (blob: Blob, part: number) => Promise<void>, maxBytes = 64 * 1024 * 1024, maxFiles = 8) {
  let files: { name: string; blob: Blob }[] = [];
  let bytes = 0;
  let parts = 0;
  const flush = async () => {
    if (!files.length) return;
    const current = files;
    const zip = await buildClipZip(current);
    await onPart(zip, parts + 1);
    parts += 1;
    files = [];
    bytes = 0;
  };
  return {
    async add(file: { name: string; blob: Blob }) {
      if (files.length && (bytes + file.blob.size > maxBytes || files.length >= maxFiles)) await flush();
      files.push(file);
      bytes += file.blob.size;
      if (bytes >= maxBytes || files.length >= maxFiles) await flush();
    },
    async finish() { await flush(); return parts; },
  };
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

// Always saves straight to the device; the share sheet confused users.
export async function deliverFile(blob: Blob, filename: string) {
  downloadBlob(blob, filename);
}
