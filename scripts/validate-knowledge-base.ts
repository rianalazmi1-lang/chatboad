import fs from "fs/promises";
import path from "path";
import { validateManifestObject } from "../lib/manifest-validator";
import { APP_CONFIG } from "../lib/config";
import type { KnowledgeBaseIndex } from "../types";

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const rootDir = process.cwd();
  const kbDir = path.join(rootDir, "knowledge-base");
  const manifestPath = path.join(kbDir, "manifest.json");
  const indexPath = path.join(rootDir, "src", "generated", "kb-index.json");
  const publicIndexPath = path.join(rootDir, "src", "generated", "kb-public-index.json");

  console.log("== Sobat Dinkes: Validasi Knowledge Base ==");

  const errors: string[] = [];
  const warnings: string[] = [];

  if (!(await fileExists(manifestPath))) {
    console.error("[ERROR] knowledge-base/manifest.json tidak ditemukan.");
    process.exit(1);
  }

  const manifestRaw = JSON.parse(await fs.readFile(manifestPath, "utf-8")) as unknown;
  const manifestResult = validateManifestObject(manifestRaw);
  errors.push(...manifestResult.errors);
  warnings.push(...manifestResult.warnings);

  if (manifestResult.manifest) {
    for (const doc of manifestResult.manifest.documents) {
      const docAbsPath = path.resolve(kbDir, doc.filePath);
      if (!(await fileExists(docAbsPath))) {
        errors.push(`File dokumen tidak ditemukan untuk ${doc.id}: ${doc.filePath}`);
      }
    }
  }

  // Validasi generated index jika sudah dibuat
  if (await fileExists(indexPath)) {
    const idx = JSON.parse(await fs.readFile(indexPath, "utf-8")) as KnowledgeBaseIndex;

    if (idx.embeddingDimensions !== APP_CONFIG.embeddingDimensions) {
      warnings.push(
        `Dimensi embedding index (${idx.embeddingDimensions}) berbeda dari konfigurasi (${APP_CONFIG.embeddingDimensions}).`
      );
    }

    for (const chunk of idx.chunks) {
      if (chunk.status !== "Published") {
        errors.push(
          `Pelanggaran aturan: chunk ${chunk.chunkId} memiliki status '${chunk.status}' (harus Published).`
        );
      }
      if (!Array.isArray(chunk.embedding) || chunk.embedding.length !== idx.embeddingDimensions) {
        errors.push(
          `Dimensi embedding tidak valid pada chunk ${chunk.chunkId} (diharapkan ${idx.embeddingDimensions}).`
        );
      }
    }

    if (idx.embeddingMode === "offline-fallback") {
      warnings.push(
        "Index saat ini menggunakan embedding 'offline-fallback'. Set GEMINI_API_KEY dan jalankan `npm run kb:build` sebelum deployment produksi."
      );
    }
  } else {
    warnings.push("src/generated/kb-index.json belum ada. Jalankan `npm run kb:build` untuk membuatnya.");
  }

  if (await fileExists(publicIndexPath)) {
    const pubIdx = JSON.parse(await fs.readFile(publicIndexPath, "utf-8")) as KnowledgeBaseIndex;
    const leakedInternal = pubIdx.chunks.filter((c) => c.accessMode !== "PUBLIC");
    if (leakedInternal.length > 0) {
      errors.push(
        `KEBOCORAN KEAMANAN: ${leakedInternal.length} chunk non-PUBLIC ditemukan di kb-public-index.json!`
      );
    }
  }

  for (const w of warnings) {
    console.warn(`[WARN] ${w}`);
  }

  if (errors.length > 0) {
    console.error("\n[FAILED] Ditemukan kesalahan validasi:");
    for (const e of errors) {
      console.error(`  - ${e}`);
    }
    process.exit(1);
  }

  console.log("[PASS] Validasi manifest, berkas sumber, dan integritas index selesai tanpa error.");
}

main().catch((err) => {
  console.error("Error fatal pada validate-knowledge-base:", err);
  process.exit(1);
});
