import { GoogleGenAI } from "@google/genai";
import { APP_CONFIG } from "./config";
import { normalizeVector } from "./vector-math";

export interface EmbeddingResult {
  vector: number[];
  mode: "gemini-embedding-001" | "offline-fallback";
}

function tokenizeForFallback(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function fnv1aHash(str: string, seed: number): number {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Proyeksi vektor deterministik lokal (feature hashing n-gram) yang HANYA digunakan
 * saat pipeline lokal dijalankan tanpa GEMINI_API_KEY (mode offline-fallback).
 * Tidak pernah diklaim sebagai embedding Gemini asli.
 */
export function buildOfflineFallbackEmbedding(
  text: string,
  dimensions: number = APP_CONFIG.embeddingDimensions
): number[] {
  const vec = new Array<number>(dimensions).fill(0);
  const tokens = tokenizeForFallback(text);
  if (tokens.length === 0) {
    return vec;
  }

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const idx1 = fnv1aHash(token, 17) % dimensions;
    const sign1 = (fnv1aHash(token, 31) & 1) === 0 ? 1 : -1;
    vec[idx1] += sign1;

    // Bigram untuk menangkap frasa kebijakan/istilah layanan
    if (i + 1 < tokens.length) {
      const bigram = `${token}_${tokens[i + 1]}`;
      const idx2 = fnv1aHash(bigram, 53) % dimensions;
      const sign2 = (fnv1aHash(bigram, 79) & 1) === 0 ? 1 : -1;
      vec[idx2] += 0.7 * sign2;
    }
  }

  return normalizeVector(vec);
}

/**
 * Menghasilkan embedding menggunakan Google Gemini API (`gemini-embedding-001`)
 * dengan dimensi output default 768.
 */
export async function generateGeminiEmbedding(
  text: string,
  options?: {
    apiKey?: string;
    taskType?: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";
    dimensions?: number;
  }
): Promise<number[]> {
  const apiKey = options?.apiKey ?? process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    throw new Error("GEMINI_API_KEY belum dikonfigurasi di server.");
  }

  const dimensions = options?.dimensions ?? APP_CONFIG.embeddingDimensions;
  const ai = new GoogleGenAI({ apiKey });

  const response = await ai.models.embedContent({
    model: APP_CONFIG.embeddingModel,
    contents: text,
    config: {
      outputDimensionality: dimensions,
      taskType: options?.taskType,
    },
  });

  const values = response.embeddings?.[0]?.values;
  if (!values || values.length === 0) {
    throw new Error("Gemini API mengembalikan vektor embedding kosong.");
  }

  return normalizeVector(values);
}

/**
 * Menghasilkan embedding batch untuk skrip build lokal.
 * Menggunakan Gemini Embedding jika GEMINI_API_KEY tersedia.
 * Jika allowOfflineFallback=true dan API key tidak tersedia, menggunakan proyeksi offline
 * yang ditandai secara eksplisit pada metadata index.
 */
export async function generateDocumentChunkEmbedding(
  text: string,
  options: {
    allowOfflineFallback: boolean;
    apiKey?: string;
  }
): Promise<EmbeddingResult> {
  const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY;
  const hasRealKey = Boolean(apiKey && apiKey !== "your_gemini_api_key_here");

  if (hasRealKey) {
    const vector = await generateGeminiEmbedding(text, {
      apiKey,
      taskType: "RETRIEVAL_DOCUMENT",
    });
    return { vector, mode: "gemini-embedding-001" };
  }

  if (!options.allowOfflineFallback) {
    throw new Error(
      "GEMINI_API_KEY wajib diset untuk membuat embedding menggunakan gemini-embedding-001."
    );
  }

  return {
    vector: buildOfflineFallbackEmbedding(text),
    mode: "offline-fallback",
  };
}
