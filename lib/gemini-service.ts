import { GoogleGenAI } from "@google/genai";
import type { AccessMode, ChatHistoryMessage, RetrievedChunk } from "@/types";
import { APP_CONFIG } from "./config";
import { buildSystemPrompt, formatRetrievedContext } from "./system-prompt";

export class GeminiServiceError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode: number = 502) {
    super(message);
    this.name = "GeminiServiceError";
    this.statusCode = statusCode;
  }
}

export interface GenerateGroundedAnswerInput {
  question: string;
  mode: AccessMode;
  retrieved: RetrievedChunk[];
  history?: ChatHistoryMessage[];
  apiKey?: string;
}

export async function generateGroundedAnswer(
  input: GenerateGroundedAnswerInput
): Promise<{ answer: string; model: string }> {
  const apiKey = input.apiKey ?? process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    throw new GeminiServiceError(
      "GEMINI_API_KEY belum dikonfigurasi pada server.",
      503
    );
  }

  const ai = new GoogleGenAI({ apiKey });
  const systemInstruction = buildSystemPrompt(input.mode);
  const contextBlock = formatRetrievedContext(input.retrieved);

  const boundedHistory = (input.history ?? []).slice(-APP_CONFIG.maxHistoryMessages);
  const contents = [
    ...boundedHistory.map((msg) => ({
      role: msg.role === "assistant" ? ("model" as const) : ("user" as const),
      parts: [{ text: msg.content.slice(0, APP_CONFIG.maxHistoryMessageLength) }],
    })),
    {
      role: "user" as const,
      parts: [
        {
          text: `${contextBlock}\n\nPertanyaan Pengguna:\n${input.question}`,
        },
      ],
    },
  ];

  try {
    const response = await ai.models.generateContent({
      model: APP_CONFIG.chatModel,
      contents,
      config: {
        systemInstruction,
        temperature: 0.1,
        maxOutputTokens: 1500,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new GeminiServiceError(
        "Model Gemini tidak menghasilkan teks jawaban.",
        502
      );
    }

    return {
      answer: text,
      model: APP_CONFIG.chatModel,
    };
  } catch (err) {
    if (err instanceof GeminiServiceError) {
      throw err;
    }

    const message = err instanceof Error ? err.message : String(err);
    const lower = message.toLowerCase();

    if (lower.includes("api key") || lower.includes("401") || lower.includes("403") || lower.includes("permission")) {
      throw new GeminiServiceError(
        "Autentikasi ke layanan Gemini API gagal. Periksa konfigurasi GEMINI_API_KEY di server.",
        502
      );
    }
    if (lower.includes("429") || lower.includes("quota") || lower.includes("resource_exhausted")) {
      throw new GeminiServiceError(
        "Batas kuota Gemini API tercapai sementara. Silakan coba beberapa saat lagi.",
        429
      );
    }

    throw new GeminiServiceError(
      "Gagal berkomunikasi dengan layanan Gemini API. Silakan coba kembali.",
      502
    );
  }
}
