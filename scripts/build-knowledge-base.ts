import fs from "fs/promises";
import path from "path";
import dotenv from "dotenv";
import { APP_CONFIG } from "../lib/config";
import { validateManifestObject } from "../lib/manifest-validator";
import { parseDocumentFile } from "../lib/document-parser";
import { chunkDocument } from "../lib/chunking-service";
import { generateDocumentChunkEmbedding } from "../lib/embedding-service";
import type {
  DocumentProcessingResult,
  EmbeddingProviderMode,
  KnowledgeBaseIndex,
  KnowledgeChunk,
} from "../types";

dotenv.config({ path: ".env.local" });
dotenv.config();

async function main() {
  const args = new Set(process.argv.slice(2));
  const publicOnly = args.has("--public-only");
  const requireApi = args.has("--require-api");
  const strict = args.has("--strict");

  const rootDir = process.cwd();
  const kbDir = path.join(rootDir, "knowledge-base");
  const manifestPath = path.join(kbDir, "manifest.json");
  const generatedDir = path.join(rootDir, "src", "generated");

  console.log("== Sobat Dinkes: Build Knowledge Base Index ==");
  console.log(`Scope: ${publicOnly ? "PUBLIC ONLY" : "FULL (INTERNAL + PUBLIC)"}`);

  const manifestRaw = JSON.parse(await fs.readFile(manifestPath, "utf-8")) as unknown;
  const validation = validateManifestObject(manifestRaw);
  for (const w of validation.warnings) {
    console.warn(`[WARN] Manifest: ${w}`);
  }
  if (!validation.valid || !validation.manifest) {
    console.error("[ERROR] Validasi manifest gagal:");
    validation.errors.forEach((e) => console.error(`  - ${e}`));
    process.exit(1);
  }

  const manifest = validation.manifest;
  const hasGeminiKey = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "your_gemini_api_key_here"
  );

  if (!hasGeminiKey) {
    if (requireApi) {
      console.error(
        "[ERROR] GEMINI_API_KEY tidak ditemukan dan flag --require-api aktif. Proses dibatalkan."
      );
      process.exit(1);
    }
    console.warn(
      "[WARN] GEMINI_API_KEY tidak ditemukan. Menggunakan mode 'offline-fallback' untuk vektor lokal.\n" +
        "       Untuk produksi, set GEMINI_API_KEY dan jalankan ulang `npm run kb:build` agar menggunakan `gemini-embedding-001`."
    );
  }

  const allChunks: KnowledgeChunk[] = [];
  const docResults: DocumentProcessingResult[] = [];
  let embeddingMode: EmbeddingProviderMode = hasGeminiKey
    ? "gemini-embedding-001"
    : "offline-fallback";

  const candidateDocs = publicOnly
    ? manifest.documents.filter((d) => d.accessMode === "PUBLIC")
    : manifest.documents;

  for (const doc of candidateDocs) {
    const processedAt = new Date().toISOString();

    if (doc.status !== "Published") {
      docResults.push({
        documentId: doc.id,
        title: doc.title,
        accessMode: doc.accessMode,
        status: doc.status,
        version: doc.version,
        documentNumber: doc.documentNumber,
        category: doc.category,
        unit: doc.unit,
        effectiveDate: doc.effectiveDate,
        format: doc.format,
        filePath: doc.filePath,
        updatedAt: doc.updatedAt,
        processedAt,
        state: "skipped_non_published",
        chunkCount: 0,
        totalTokens: 0,
        ocrUsed: false,
        reason: `Status dokumen adalah '${doc.status}' (hanya 'Published' yang diindeks).`,
        warnings: [],
      });
      console.log(`[SKIP] ${doc.id} (${doc.status})`);
      continue;
    }

    try {
      const parsed = await parseDocumentFile(kbDir, doc);
      const rawChunks = chunkDocument(parsed, doc, {
        targetTokens: APP_CONFIG.chunkTargetTokens,
        overlapTokens: APP_CONFIG.chunkOverlapTokens,
      });

      let docTokens = 0;
      for (const rawChunk of rawChunks) {
        const embeddingInput = [
          `Dokumen: ${doc.title}`,
          `Nomor: ${doc.documentNumber} | Versi: ${doc.version}`,
          `Kategori: ${doc.category} | Unit: ${doc.unit}`,
          rawChunk.section ? `Bagian: ${rawChunk.section}` : "",
          rawChunk.pageNumber ? `Halaman: ${rawChunk.pageNumber}` : "",
          "",
          rawChunk.content,
        ]
          .filter(Boolean)
          .join("\n");

        const emb = await generateDocumentChunkEmbedding(embeddingInput, {
          allowOfflineFallback: !requireApi,
        });
        embeddingMode = emb.mode;

        allChunks.push({
          ...rawChunk,
          embedding: emb.vector,
        });
        docTokens += rawChunk.tokenCount;
      }

      docResults.push({
        documentId: doc.id,
        title: doc.title,
        accessMode: doc.accessMode,
        status: doc.status,
        version: doc.version,
        documentNumber: doc.documentNumber,
        category: doc.category,
        unit: doc.unit,
        effectiveDate: doc.effectiveDate,
        format: doc.format,
        filePath: doc.filePath,
        updatedAt: doc.updatedAt,
        processedAt,
        state: "processed",
        chunkCount: rawChunks.length,
        totalTokens: docTokens,
        ocrUsed: parsed.ocrUsed,
        warnings: parsed.warnings,
      });

      console.log(
        `[OK] ${doc.id} (${doc.accessMode}, v${doc.version}) -> ${rawChunks.length} chunk, ${docTokens} token [${embeddingMode}]`
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      docResults.push({
        documentId: doc.id,
        title: doc.title,
        accessMode: doc.accessMode,
        status: doc.status,
        version: doc.version,
        documentNumber: doc.documentNumber,
        category: doc.category,
        unit: doc.unit,
        effectiveDate: doc.effectiveDate,
        format: doc.format,
        filePath: doc.filePath,
        updatedAt: doc.updatedAt,
        processedAt,
        state: "failed",
        chunkCount: 0,
        totalTokens: 0,
        ocrUsed: false,
        reason,
        warnings: [],
      });
      console.error(`[FAIL] ${doc.id}: ${reason}`);
    }
  }

  const processedDocuments = docResults.filter((d) => d.state === "processed").length;
  const skippedDocuments = docResults.filter((d) => d.state === "skipped_non_published").length;
  const failedDocuments = docResults.filter((d) => d.state === "failed").length;
  const publishedDocuments = candidateDocs.filter((d) => d.status === "Published").length;
  const internalChunks = allChunks.filter((c) => c.accessMode === "INTERNAL").length;
  const publicChunks = allChunks.filter((c) => c.accessMode === "PUBLIC").length;

  const indexPayload: KnowledgeBaseIndex = {
    schemaVersion: APP_CONFIG.schemaVersion,
    appName: APP_CONFIG.appName,
    generatedAt: new Date().toISOString(),
    embeddingModel: APP_CONFIG.embeddingModel,
    embeddingDimensions: APP_CONFIG.embeddingDimensions,
    embeddingMode,
    chunkTargetTokens: APP_CONFIG.chunkTargetTokens,
    chunkOverlapTokens: APP_CONFIG.chunkOverlapTokens,
    scope: publicOnly ? "public" : "full",
    stats: {
      totalManifestDocuments: candidateDocs.length,
      publishedDocuments,
      processedDocuments,
      skippedDocuments,
      failedDocuments,
      totalChunks: allChunks.length,
      internalChunks,
      publicChunks,
    },
    documents: docResults,
    chunks: allChunks,
  };

  await fs.mkdir(generatedDir, { recursive: true });
  const mainIndexPath = path.join(generatedDir, "kb-index.json");
  await fs.writeFile(mainIndexPath, JSON.stringify(indexPayload, null, 2), "utf-8");

  // Buat index khusus PUBLIC agar deployment publik dapat mengisolasi dokumen INTERNAL sepenuhnya
  const publicDocs = docResults.filter((d) => d.accessMode === "PUBLIC");
  const publicOnlyChunks = allChunks.filter((c) => c.accessMode === "PUBLIC");
  const publicIndexPayload: KnowledgeBaseIndex = {
    ...indexPayload,
    scope: "public",
    stats: {
      totalManifestDocuments: publicDocs.length,
      publishedDocuments: publicDocs.filter((d) => d.status === "Published").length,
      processedDocuments: publicDocs.filter((d) => d.state === "processed").length,
      skippedDocuments: publicDocs.filter((d) => d.state === "skipped_non_published").length,
      failedDocuments: publicDocs.filter((d) => d.state === "failed").length,
      totalChunks: publicOnlyChunks.length,
      internalChunks: 0,
      publicChunks: publicOnlyChunks.length,
    },
    documents: publicDocs,
    chunks: publicOnlyChunks,
  };

  const publicIndexPath = path.join(generatedDir, "kb-public-index.json");
  await fs.writeFile(publicIndexPath, JSON.stringify(publicIndexPayload, null, 2), "utf-8");

  console.log("\n== Ringkasan Pemrosesan Knowledge Base ==");
  console.log(`Total dokumen manifest : ${indexPayload.stats.totalManifestDocuments}`);
  console.log(`Berhasil diproses      : ${processedDocuments}`);
  console.log(`Dilewati (non-Publish) : ${skippedDocuments}`);
  console.log(`Gagal diproses         : ${failedDocuments}`);
  console.log(`Total chunks           : ${allChunks.length} (INTERNAL=${internalChunks}, PUBLIC=${publicChunks})`);
  console.log(`Output utama           : ${mainIndexPath}`);
  console.log(`Output publik          : ${publicIndexPath}`);

  if (strict && failedDocuments > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Error fatal pada build-knowledge-base:", err);
  process.exit(1);
});
