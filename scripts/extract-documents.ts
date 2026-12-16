import fs from "fs/promises";
import path from "path";
import dotenv from "dotenv";
import { validateManifestObject } from "../lib/manifest-validator";
import { parseDocumentFile } from "../lib/document-parser";
import type { KnowledgeManifest } from "../types";

dotenv.config({ path: ".env.local" });
dotenv.config();

async function main() {
  const rootDir = process.cwd();
  const kbDir = path.join(rootDir, "knowledge-base");
  const manifestPath = path.join(kbDir, "manifest.json");
  const outDir = path.join(kbDir, ".extracted-cache");

  console.log("== Sobat Dinkes: Ekstraksi Dokumen Knowledge Base ==");
  const manifestRaw = JSON.parse(await fs.readFile(manifestPath, "utf-8")) as unknown;
  const validation = validateManifestObject(manifestRaw);

  if (!validation.valid || !validation.manifest) {
    console.error("Validasi manifest gagal:");
    validation.errors.forEach((err) => console.error(`  - ${err}`));
    process.exit(1);
  }

  const manifest: KnowledgeManifest = validation.manifest;
  await fs.mkdir(outDir, { recursive: true });

  let extractedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const doc of manifest.documents) {
    if (doc.status !== "Published") {
      skippedCount += 1;
      console.log(`[SKIP] ${doc.id} (${doc.status}) - hanya dokumen Published yang diekstrak.`);
      continue;
    }

    try {
      const parsed = await parseDocumentFile(kbDir, doc);
      const outPath = path.join(outDir, `${doc.id}.json`);
      await fs.writeFile(
        outPath,
        JSON.stringify(
          {
            metadata: doc,
            parsed,
            extractedAt: new Date().toISOString(),
          },
          null,
          2
        ),
        "utf-8"
      );
      extractedCount += 1;
      console.log(
        `[OK] ${doc.id} (${doc.format.toUpperCase()}) -> ${parsed.sections.length} bagian, ${parsed.cleanedText.length} karakter${parsed.ocrUsed ? " [OCR]" : ""}`
      );
      for (const w of parsed.warnings) {
        console.warn(`     [WARN] ${w}`);
      }
    } catch (error) {
      failedCount += 1;
      console.error(
        `[FAIL] ${doc.id} (${doc.filePath}): ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  console.log(
    `\nSelesai ekstraksi: ${extractedCount} berhasil, ${skippedCount} dilewati (non-Published), ${failedCount} gagal.`
  );
  if (failedCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Error fatal pada extract-documents:", err);
  process.exit(1);
});
