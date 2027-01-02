import { createServerFn } from "@tanstack/react-start";
import type { TranscriptUnit } from "./clip-topics";

export const transcribeClipUnit = createServerFn({ method: "POST" })
  .inputValidator((value: unknown): { audio: string; consent: true } => {
    if (!value || typeof value !== "object" || !("consent" in value) || value.consent !== true || !("audio" in value) || typeof value.audio !== "string" || value.audio.length < 1400 || value.audio.length > 1_300_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value.audio)) throw new Error("Suara atau persetujuan analisis tidak valid.");
    return { audio: value.audio, consent: true };
  })
  .handler(async ({ data }) => {
    const { transcribeUnit } = await import("./clip-topics.server");
    return transcribeUnit(data.audio);
  });

export const analyzeClipTopics = createServerFn({ method: "POST" })
  .inputValidator((value: unknown): { units: TranscriptUnit[]; minimum: number; maximum: number; consent: true } => {
    if (!value || typeof value !== "object" || !("consent" in value) || value.consent !== true || !("units" in value) || !Array.isArray(value.units) || !value.units.length || value.units.length > 720 || !("minimum" in value) || typeof value.minimum !== "number" || ![30, 45, 60].includes(value.minimum)) throw new Error("Transkrip atau persetujuan analisis tidak valid.");
    if (!("maximum" in value) || typeof value.maximum !== "number" || ![30, 60, 180].includes(value.maximum) || value.maximum < value.minimum) throw new Error("Batas durasi tidak valid.");
    let textSize = 0;
    let previousEnd: number | undefined;
    const units: TranscriptUnit[] = value.units.map((unit: unknown) => {
      if (!unit || typeof unit !== "object" || !("start" in unit) || typeof unit.start !== "number" || !Number.isFinite(unit.start) || unit.start < 0 || !("end" in unit) || typeof unit.end !== "number" || !Number.isFinite(unit.end) || unit.end <= unit.start || unit.end - unit.start > 30.01 || !("text" in unit) || typeof unit.text !== "string" || unit.text.length > 6000 || !("startSafe" in unit) || typeof unit.startSafe !== "boolean" || !("endSafe" in unit) || typeof unit.endSafe !== "boolean" || (previousEnd !== undefined && Math.abs(unit.start - previousEnd) > 0.05)) throw new Error("Waktu transkrip tidak valid.");
      previousEnd = unit.end;
      textSize += unit.text.length;
      return { start: unit.start, end: unit.end, text: unit.text, startSafe: unit.startSafe, endSafe: unit.endSafe };
    });
    if (textSize > 80000 || (units.at(-1)?.end ?? 0) - (units[0]?.start ?? 0) > 7200) throw new Error("Pilih bagian video yang lebih pendek untuk analisis.");
    return { units, minimum: value.minimum, maximum: value.maximum, consent: true };
  })
  .handler(async ({ data }) => {
    const { analyzeTopics } = await import("./clip-topics.server");
    return analyzeTopics(data.units, data.minimum, data.maximum);
  });