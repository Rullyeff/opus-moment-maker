import JSZip from "jszip";
import type { Clip } from "./clip-plan";
import { clipRendererVersion } from "./clip-export-profile";
import type { ClipAudioMode } from "./clip-audio";

export type RenderedEntry = { key: string; blob: Blob };
export type RenderedMap = Record<number, RenderedEntry>;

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
  return next;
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
