import { GatewayError, streamResponse, transcribeAudio } from "@lovable.dev/ai-gateway";
import { topicSelectionPrompt, type TopicSection, type TranscriptUnit } from "./clip-topics";

function analysisError(error: unknown): Error {
  if (error instanceof GatewayError) {
    if (error.httpStatus === 402) return new Error("Kredit AI belum cukup. Klip tidak dibuat; tambah kredit sebelum mencoba lagi.");
    if (error.httpStatus === 429) return new Error("Analisis AI sedang penuh. Klip tidak dibuat; coba lagi nanti.");
    // IDs only, never log uploaded audio, transcripts, tokens or raw errors.
    console.error("Clip topic analysis failed", error.code, error.ids);
  }
  return new Error("Analisis pembahasan belum berhasil. Tidak ada potongan waktu pengganti; coba lagi nanti.");
}

export async function transcribeUnit(encoded: string): Promise<string> {
  try {
    const binary = atob(encoded);
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    const header = new DataView(bytes.buffer);
    if (bytes.length < 1000 || String.fromCharCode(...bytes.subarray(0, 4)) !== "RIFF" || String.fromCharCode(...bytes.subarray(8, 12)) !== "WAVE" || String.fromCharCode(...bytes.subarray(12, 16)) !== "fmt " || String.fromCharCode(...bytes.subarray(36, 40)) !== "data" || header.getUint16(20, true) !== 1 || header.getUint16(22, true) !== 1 || header.getUint32(24, true) !== 16000 || header.getUint16(34, true) !== 16 || header.getUint32(40, true) !== bytes.length - 44 || bytes.length > 960364) throw new Error("Invalid WAV");
    const result = await transcribeAudio({ model: "openai/gpt-transcribe", file: new File([bytes], "speech.wav", { type: "audio/wav" }), prompt: "Transkripsikan ucapan asli dengan setia. Jangan melengkapi kalimat yang terpotong dan jangan menambah ucapan saat hening." });
    const text = typeof result === "string" ? result : result.text;
    if (text.length > 6000) throw new Error("Transcript too long");
    return text.trim();
  } catch (error) { throw analysisError(error); }
}

export async function analyzeTopics(units: TranscriptUnit[], minimum: number, maximum = 180): Promise<TopicSection[]> {
  try {
    const stream = await streamResponse({
      model: "openai/gpt-6.1-sol",
      input: [{ role: "user", content: topicSelectionPrompt(units, minimum, maximum) }],
      text: { format: { type: "json_schema", name: "complete_clip_topics", strict: true, schema: {
        type: "object", additionalProperties: false, required: ["sections"], properties: {
          sections: { type: "array", items: { type: "object", additionalProperties: false,
            required: ["first", "last", "title", "topic", "complete", "confidence"], properties: {
              first: { type: "integer" }, last: { type: "integer" }, title: { type: "string" }, topic: { type: "string" }, complete: { type: "boolean" }, confidence: { type: "number" },
            },
          } },
        },
      } } },
    });
    let finalText: string | null = null;
    for await (const event of stream) {
      if (event.type === "response.completed") {
        const response = event.response;
        if (response.status !== "completed") throw new Error("Incomplete analysis");
        const pieces: string[] = [];
        for (const item of response.output) if (item.type === "message") for (const content of item.content) {
          if (content.type === "refusal") throw new Error("Refused analysis");
          if (content.type === "output_text") pieces.push(content.text);
        }
        finalText = pieces.join("");
      }
    }
    if (finalText === null) throw new Error("Missing completed analysis");
    const parsed: unknown = JSON.parse(finalText);
    if (!parsed || typeof parsed !== "object" || !("sections" in parsed) || !Array.isArray(parsed.sections) || parsed.sections.length > 720) throw new Error("Invalid analysis");
    return parsed.sections.map((section: unknown): TopicSection => {
      if (!section || typeof section !== "object" || !("first" in section) || typeof section.first !== "number" || !("last" in section) || typeof section.last !== "number" || !("title" in section) || typeof section.title !== "string" || section.title.length > 200 || !("topic" in section) || typeof section.topic !== "string" || section.topic.length > 100 || !("complete" in section) || typeof section.complete !== "boolean" || !("confidence" in section) || typeof section.confidence !== "number" || !Number.isFinite(section.confidence)) throw new Error("Invalid section");
      return { first: section.first, last: section.last, title: section.title, topic: section.topic, complete: section.complete, confidence: section.confidence };
    });
  } catch (error) { throw analysisError(error); }
}