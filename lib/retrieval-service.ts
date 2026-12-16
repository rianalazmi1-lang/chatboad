import type { AccessMode, KnowledgeBaseIndex, RetrievedChunk, SourceReference } from "@/types";
import { APP_CONFIG } from "./config";
import { getEligibleChunksForMode } from "./knowledge-engine";
import { cosineSimilarity } from "./vector-math";

export interface RetrievalOptions {
  topK?: number;
  minSimilarity?: number;
  indexOverride?: KnowledgeBaseIndex;
}

/**
 * Mengambil maksimal `topK` (bawaan: 5) chunk terbaik berdasarkan cosine similarity
 * dengan filter status Published dan mode akses yang dijalankan sepenuhnya di server.
 */
export function retrieveRelevantChunks(
  queryEmbedding: number[],
  mode: AccessMode,
  options: RetrievalOptions = {}
): RetrievedChunk[] {
  const topK = Math.min(options.topK ?? APP_CONFIG.topKChunks, 5);
  const minSimilarity = options.minSimilarity ?? APP_CONFIG.minSimilarityThreshold;
  const candidates = getEligibleChunksForMode(mode, options.indexOverride);

  const scored: RetrievedChunk[] = candidates
    .map((chunk) => ({
      chunk,
      similarity: cosineSimilarity(queryEmbedding, chunk.embedding),
    }))
    .filter((item) => item.similarity >= minSimilarity)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK);

  return scored;
}

export function mapRetrievedToReferences(retrieved: RetrievedChunk[]): SourceReference[] {
  return retrieved.map(({ chunk, similarity }) => {
    const cleanExcerpt =
      chunk.content.length > 260 ? `${chunk.content.slice(0, 260).trim()}...` : chunk.content;

    return {
      chunkId: chunk.chunkId,
      documentId: chunk.documentId,
      title: chunk.documentTitle,
      documentNumber: chunk.documentNumber,
      category: chunk.category,
      accessMode: chunk.accessMode,
      version: chunk.version,
      effectiveDate: chunk.effectiveDate,
      unit: chunk.unit,
      pageNumber: chunk.pageNumber,
      section: chunk.section,
      similarity: Number(similarity.toFixed(4)),
      excerpt: cleanExcerpt,
    };
  });
}
