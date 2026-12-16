import { z } from "zod";
import type {
  AccessMode,
  ChatHistoryMessage,
  ChatResponsePayload,
  KnowledgeBaseIndex,
  RetrievedChunk,
  UserRole,
} from "@/types";
import { APP_CONFIG } from "./config";
import { canAccessChatMode } from "./access-control";
import { generateGeminiEmbedding } from "./embedding-service";
import { loadKnowledgeIndex } from "./knowledge-engine";
import { mapRetrievedToReferences, retrieveRelevantChunks } from "./retrieval-service";
import { GeminiServiceError, generateGroundedAnswer } from "./gemini-service";

export const chatRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(2, "Pertanyaan minimal 2 karakter.")
    .max(APP_CONFIG.maxQuestionLength, `Pertanyaan maksimal ${APP_CONFIG.maxQuestionLength} karakter.`),
  mode: z.enum(["PUBLIC", "INTERNAL"]),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(APP_CONFIG.maxHistoryMessageLength),
      })
    )
    .max(APP_CONFIG.maxHistoryMessages)
    .optional(),
});

export class ChatEngineError extends Error {
  public readonly code:
    | "VALIDATION_ERROR"
    | "UNAUTHORIZED"
    | "FORBIDDEN"
    | "GEMINI_API_ERROR"
    | "INDEX_UNAVAILABLE";
  public readonly statusCode: number;

  constructor(
    code:
      | "VALIDATION_ERROR"
      | "UNAUTHORIZED"
      | "FORBIDDEN"
      | "GEMINI_API_ERROR"
      | "INDEX_UNAVAILABLE",
    message: string,
    statusCode: number
  ) {
    super(message);
    this.name = "ChatEngineError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface ChatEngineDependencies {
  loadIndex?: () => KnowledgeBaseIndex;
  embedQuery?: (text: string) => Promise<number[]>;
  generateAnswer?: (input: {
    question: string;
    mode: AccessMode;
    retrieved: RetrievedChunk[];
    history?: ChatHistoryMessage[];
  }) => Promise<{ answer: string; model: string }>;
}

/**
 * Orkestrasi 10 langkah RAG Chat Engine:
 * 1-2. Validasi pertanyaan, 3. Verifikasi mode di server, 4. Embedding pertanyaan,
 * 5-7. Retrieval top-5 chunk Published + terfilter akses, 8-10. Generasi Gemini & sumber.
 */
export async function executeChatPipeline(
  rawBody: unknown,
  role: UserRole,
  deps: ChatEngineDependencies = {}
): Promise<ChatResponsePayload> {
  const parsed = chatRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstErr = parsed.error.issues[0]?.message || "Input permintaan chat tidak valid.";
    throw new ChatEngineError("VALIDATION_ERROR", firstErr, 400);
  }

  const { message, mode, history } = parsed.data;

  // Langkah 3 & 6: Verifikasi hak akses mode di server
  if (!canAccessChatMode(role, mode)) {
    throw new ChatEngineError(
      role === "GUEST" ? "UNAUTHORIZED" : "FORBIDDEN",
      "Akses ke Mode INTERNAL memerlukan autentikasi akun ASN atau Admin yang sah.",
      role === "GUEST" ? 401 : 403
    );
  }

  let index: KnowledgeBaseIndex;
  try {
    index = (deps.loadIndex ?? loadKnowledgeIndex)();
  } catch (err) {
    throw new ChatEngineError(
      "INDEX_UNAVAILABLE",
      err instanceof Error ? err.message : "Knowledge index belum tersedia.",
      503
    );
  }

  // Langkah 4: Buat embedding pertanyaan dengan gemini-embedding-001 (768 dims)
  let queryEmbedding: number[];
  try {
    queryEmbedding = await (deps.embedQuery ??
      ((text: string) =>
        generateGeminiEmbedding(text, {
          taskType: "RETRIEVAL_QUERY",
          dimensions: index.embeddingDimensions,
        })))(message);
  } catch (err) {
    throw new ChatEngineError(
      "GEMINI_API_ERROR",
      err instanceof Error ? err.message : "Gagal membuat embedding pertanyaan.",
      502
    );
  }

  // Langkah 5-7: Cari maksimal 5 chunk terbaik yang Published dan sesuai mode akses
  const retrieved = retrieveRelevantChunks(queryEmbedding, mode, {
    topK: APP_CONFIG.topKChunks,
    indexOverride: index,
  });

  // Jika tidak ada chunk relevan ditemukan, jangan mengarang jawaban
  if (retrieved.length === 0) {
    return {
      answer:
        "Informasi terkait pertanyaan Anda **belum ditemukan** dalam dokumen resmi yang berstatus Published pada mode akses ini.\n\n" +
        "**Fakta Dokumen:** Tidak ada potongan dokumen resmi yang memenuhi ambang relevansi untuk pertanyaan tersebut.\n\n" +
        "**Saran:** Pastikan kata kunci sesuai atau hubungi langsung unit kerja / loket informasi Dinas Kesehatan untuk konfirmasi lebih lanjut.",
      mode,
      sources: [],
      foundRelevantSources: false,
      model: APP_CONFIG.chatModel,
      embeddingMode: index.embeddingMode,
      retrievedCount: 0,
      timestamp: new Date().toISOString(),
    };
  }

  // Langkah 8-10: Kirim konteks ke Gemini & kembalikan jawaban beserta referensi sumber
  try {
    const generated = await (deps.generateAnswer ??
      ((input) => generateGroundedAnswer(input)))({
      question: message,
      mode,
      retrieved,
      history,
    });

    return {
      answer: generated.answer,
      mode,
      sources: mapRetrievedToReferences(retrieved),
      foundRelevantSources: true,
      model: generated.model,
      embeddingMode: index.embeddingMode,
      retrievedCount: retrieved.length,
      timestamp: new Date().toISOString(),
    };
  } catch (err) {
    if (err instanceof GeminiServiceError) {
      throw new ChatEngineError("GEMINI_API_ERROR", err.message, err.statusCode);
    }
    throw new ChatEngineError(
      "GEMINI_API_ERROR",
      "Terjadi kesalahan saat menghasilkan jawaban dari Gemini.",
      502
    );
  }
}
