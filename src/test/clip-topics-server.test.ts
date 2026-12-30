import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Blob as NativeBlob } from "node:buffer";
const gateway = vi.hoisted(() => ({ transcribeAudio: vi.fn(), streamResponse: vi.fn() }));
vi.mock("@lovable.dev/ai-gateway", async (original) => ({ ...await original<object>(), ...gateway }));
import { analyzeTopics, transcribeUnit } from "@/lib/clip-topics.server";
import { pcmWav, audioBase64 } from "@/lib/clip-transcript-audio";

const topic = { first: 0, last: 1, title: "Hikmah sabar", topic: "Nasihat", complete: true, confidence: 0.9 };
const response = (text: string, status = "completed") => ({ type: "response.completed", response: { status, output: [{ type: "message", content: [{ type: "output_text", text }] }] } });
const events = async function* (items: object[]) { yield* items; };
const units = [{ start: 0, end: 30, startSafe: true, endSafe: true, text: "Sabar berarti menahan diri." }];

describe("Analisis AI tidak mengganti kegagalan dengan potongan waktu", () => {
  beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("Blob", NativeBlob); });
  afterEach(() => vi.unstubAllGlobals());
  it("menggunakan transkripsi suara asli lalu membaca hasil analisis hanya setelah selesai", async () => {
    gateway.transcribeAudio.mockResolvedValue({ text: "Ucapan asli." });
    expect(await transcribeUnit(await audioBase64(pcmWav(new Int16Array(16000))))).toBe("Ucapan asli.");
    expect(gateway.transcribeAudio.mock.calls[0]?.[0].model).toBe("openai/gpt-transcribe");
    gateway.streamResponse.mockResolvedValue(events([response(JSON.stringify({ sections: [topic] }))]));
    expect(await analyzeTopics(units, 30)).toEqual([topic]);
    expect(gateway.streamResponse.mock.calls[0]?.[0].model).toBe("openai/gpt-6.1-sol");
  });
  it("menolak audio bukan WAV sebelum pengiriman", async () => {
    await expect(transcribeUnit(btoa("x".repeat(2000)))).rejects.toThrow("Tidak ada potongan waktu pengganti");
    expect(gateway.transcribeAudio).not.toHaveBeenCalled();
  });
  it("menolak aliran terputus atau hasil parsial tanpa mencoba ulang", async () => {
    gateway.streamResponse.mockResolvedValue(events([{ type: "response.output_text.delta", delta: JSON.stringify({ sections: [topic] }) }]));
    await expect(analyzeTopics(units, 30)).rejects.toThrow("Tidak ada potongan waktu pengganti");
    expect(gateway.streamResponse).toHaveBeenCalledTimes(1);
  });
  it("menolak penolakan model dan keluaran tidak valid", async () => {
    for (const item of [response("not json"), response(JSON.stringify({ sections: [topic] }), "incomplete"), { type: "response.completed", response: { status: "completed", output: [{ type: "message", content: [{ type: "refusal", refusal: "Tidak bisa." }] }] } }]) {
      gateway.streamResponse.mockResolvedValue(events([item]));
      await expect(analyzeTopics(units, 30)).rejects.toThrow("Tidak ada potongan waktu pengganti");
    }
  });
});