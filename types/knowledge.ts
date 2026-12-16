export type AccessMode = "INTERNAL" | "PUBLIC";

export type DocumentStatus = "Published" | "Draft" | "Archived";

export type DocumentFormat = "md" | "txt" | "pdf" | "docx" | "xlsx";

export type DocumentCategory =
  | "sop"
  | "regulasi"
  | "administrasi"
  | "template"
  | "pelayanan"
  | "faq";

export interface KnowledgeDocumentMetadata {
  id: string;
  title: string;
  category: DocumentCategory;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  unit: string;
  filePath: string;
  format: DocumentFormat;
  updatedAt: string;
  summary: string;
  tags?: string[];
  isScannedPdf?: boolean;
  supersedes?: string;
}

export interface KnowledgeManifest {
  schemaVersion: string;
  organization: string;
  generatedBy: string;
  documents: KnowledgeDocumentMetadata[];
}

export interface DocumentSection {
  section: string;
  pageNumber?: number;
  content: string;
}

export interface ParsedDocument {
  documentId: string;
  rawText: string;
  cleanedText: string;
  sections: DocumentSection[];
  totalPages?: number;
  ocrUsed: boolean;
  warnings: string[];
}

export interface KnowledgeChunk {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  documentNumber: string;
  category: DocumentCategory;
  accessMode: AccessMode;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  unit: string;
  pageNumber?: number;
  section?: string;
  chunkIndex: number;
  tokenCount: number;
  content: string;
  embedding: number[];
}

export interface DocumentProcessingResult {
  documentId: string;
  title: string;
  accessMode: AccessMode;
  status: DocumentStatus;
  version: string;
  documentNumber: string;
  category: DocumentCategory;
  unit: string;
  effectiveDate: string;
  format: DocumentFormat;
  filePath: string;
  updatedAt: string;
  processedAt: string;
  state: "processed" | "skipped_non_published" | "failed";
  chunkCount: number;
  totalTokens: number;
  ocrUsed: boolean;
  reason?: string;
  warnings: string[];
}

export type EmbeddingProviderMode = "gemini-embedding-001" | "offline-fallback";

export interface KnowledgeBaseIndex {
  schemaVersion: string;
  appName: string;
  generatedAt: string;
  embeddingModel: string;
  embeddingDimensions: number;
  embeddingMode: EmbeddingProviderMode;
  chunkTargetTokens: number;
  chunkOverlapTokens: number;
  scope: "full" | "public";
  stats: {
    totalManifestDocuments: number;
    publishedDocuments: number;
    processedDocuments: number;
    skippedDocuments: number;
    failedDocuments: number;
    totalChunks: number;
    internalChunks: number;
    publicChunks: number;
  };
  documents: DocumentProcessingResult[];
  chunks: KnowledgeChunk[];
}

export interface RetrievedChunk {
  chunk: KnowledgeChunk;
  similarity: number;
}

export interface SourceReference {
  chunkId: string;
  documentId: string;
  title: string;
  documentNumber: string;
  category: DocumentCategory;
  accessMode: AccessMode;
  version: string;
  effectiveDate: string;
  unit: string;
  pageNumber?: number;
  section?: string;
  similarity: number;
  excerpt: string;
}
