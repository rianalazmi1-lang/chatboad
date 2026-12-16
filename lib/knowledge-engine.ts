import fs from "fs";
import path from "path";
import type {
  AccessMode,
  DocumentProcessingResult,
  KnowledgeBaseIndex,
  KnowledgeChunk,
  UserRole,
} from "@/types";
import { getDeploymentScope } from "./config";
import { canViewKnowledgeDocument } from "./access-control";

let cachedFullIndex: KnowledgeBaseIndex | null = null;
let cachedPublicIndex: KnowledgeBaseIndex | null = null;

function readIndexFile(filename: "kb-index.json" | "kb-public-index.json"): KnowledgeBaseIndex {
  const filePath = path.join(process.cwd(), "src", "generated", filename);
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Knowledge index (${filename}) tidak ditemukan. Jalankan \`npm run kb:build\` terlebih dahulu.`
    );
  }
  const raw = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(raw) as KnowledgeBaseIndex;
}

/**
 * Mengambil index pengetahuan sesuai scope deployment.
 * Pada DEPLOYMENT_SCOPE=public, hanya membaca kb-public-index.json sehingga dokumen INTERNAL tidak pernah dimuat.
 */
export function loadKnowledgeIndex(): KnowledgeBaseIndex {
  const scope = getDeploymentScope();
  if (scope === "public") {
    if (!cachedPublicIndex) {
      cachedPublicIndex = readIndexFile("kb-public-index.json");
    }
    return cachedPublicIndex;
  }

  if (!cachedFullIndex) {
    cachedFullIndex = readIndexFile("kb-index.json");
  }
  return cachedFullIndex;
}

export function clearKnowledgeIndexCache(): void {
  cachedFullIndex = null;
  cachedPublicIndex = null;
}

/**
 * Mengembalikan chunk yang layak untuk retrieval berdasarkan:
 * 1. Status dokumen wajib "Published"
 * 2. Hak akses mode chatbot (PUBLIC tidak pernah menerima INTERNAL)
 */
export function getEligibleChunksForMode(
  mode: AccessMode,
  indexOverride?: KnowledgeBaseIndex
): KnowledgeChunk[] {
  const index = indexOverride ?? loadKnowledgeIndex();

  return index.chunks.filter((chunk) => {
    if (chunk.status !== "Published") {
      return false;
    }
    if (mode === "PUBLIC") {
      return chunk.accessMode === "PUBLIC";
    }
    // Mode INTERNAL dapat menggunakan dokumen INTERNAL serta regulasi/info PUBLIC yang relevan
    return chunk.accessMode === "INTERNAL" || chunk.accessMode === "PUBLIC";
  });
}

export function getAuthorizedDocuments(
  role: UserRole,
  indexOverride?: KnowledgeBaseIndex
): DocumentProcessingResult[] {
  const index = indexOverride ?? loadKnowledgeIndex();
  return index.documents.filter((doc) => canViewKnowledgeDocument(role, doc));
}

export function getAuthorizedDocumentDetail(
  documentId: string,
  role: UserRole,
  indexOverride?: KnowledgeBaseIndex
): {
  document: DocumentProcessingResult;
  chunks: Array<Omit<KnowledgeChunk, "embedding">>;
} | null {
  const index = indexOverride ?? loadKnowledgeIndex();
  const doc = index.documents.find((d) => d.documentId === documentId);
  if (!doc || !canViewKnowledgeDocument(role, doc)) {
    return null;
  }

  const chunks = index.chunks
    .filter((c) => c.documentId === documentId)
    .map((chunk) => {
      const { embedding: _unusedEmbedding, ...withoutEmbedding } = chunk;
      void _unusedEmbedding;
      return withoutEmbedding;
    });

  return { document: doc, chunks };
}

export function getKnowledgeSummaryForRole(
  role: UserRole,
  indexOverride?: KnowledgeBaseIndex
) {
  const index = indexOverride ?? loadKnowledgeIndex();
  const docs = getAuthorizedDocuments(role, index);

  const publishedCount = docs.filter((d) => d.status === "Published").length;
  const internalCount = docs.filter((d) => d.accessMode === "INTERNAL").length;
  const publicCount = docs.filter((d) => d.accessMode === "PUBLIC").length;
  const totalChunks = docs.reduce((acc, d) => acc + d.chunkCount, 0);
  const failedCount = docs.filter((d) => d.state === "failed").length;
  const skippedCount = docs.filter((d) => d.state === "skipped_non_published").length;

  return {
    appName: index.appName,
    schemaVersion: index.schemaVersion,
    generatedAt: index.generatedAt,
    embeddingModel: index.embeddingModel,
    embeddingDimensions: index.embeddingDimensions,
    embeddingMode: index.embeddingMode,
    chunkTargetTokens: index.chunkTargetTokens,
    chunkOverlapTokens: index.chunkOverlapTokens,
    scope: getDeploymentScope(),
    role,
    stats: {
      visibleDocuments: docs.length,
      publishedDocuments: publishedCount,
      internalDocuments: internalCount,
      publicDocuments: publicCount,
      totalChunks,
      failedDocuments: failedCount,
      skippedDocuments: skippedCount,
    },
    documents: docs,
  };
}
