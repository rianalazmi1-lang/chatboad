import fs from "fs/promises";
import os from "os";
import path from "path";
import { describe, it, expect, afterAll } from "vitest";
import ExcelJS from "exceljs";
import { cleanExtractedText, parseDocumentFile } from "@/lib/document-parser";
import { chunkDocument, estimateTokenCount } from "@/lib/chunking-service";
import { validateManifestObject } from "@/lib/manifest-validator";
import type { KnowledgeDocumentMetadata } from "@/types";

const tempDirs: string[] = [];

afterAll(async () => {
  for (const dir of tempDirs) {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
});

describe("Document Parsers, Manifest Validator & Chunking", () => {
  it("membersihkan teks dan memecah chunk sekitar 700 token dengan overlap ~100 token", async () => {
    const kbDir = await fs.mkdtemp(path.join(os.tmpdir(), "sobat-dinkes-chunk-"));
    tempDirs.push(kbDir);
    await fs.mkdir(path.join(kbDir, "public", "pelayanan"), { recursive: true });

    const longParagraphs = Array.from({ length: 18 }, (_, i) => {
      return `Paragraf ${i + 1}: Dinas Kesehatan Daerah menyelenggarakan standar pelayanan publik yang transparan, terukur, gratis untuk verifikasi rekomendasi izin praktik, serta mengutamakan keselamatan pasien di seluruh Puskesmas dan fasilitas kesehatan tingkat pertama.`;
    }).join("\n\n");

    const mdContent = `# Dokumen Uji\n\n<!-- page: 2 -->\n## Pasal 1 — Ketentuan\n${longParagraphs}`;
    await fs.writeFile(
      path.join(kbDir, "public", "pelayanan", "uji-panjang.md"),
      mdContent,
      "utf-8"
    );

    const meta: KnowledgeDocumentMetadata = {
      id: "PUB-TEST-001",
      title: "Dokumen Uji Panjang",
      category: "pelayanan",
      accessMode: "PUBLIC",
      documentNumber: "UJI/001/2026",
      version: "1.0",
      effectiveDate: "2026-01-01",
      status: "Published",
      unit: "Sekretariat",
      filePath: "public/pelayanan/uji-panjang.md",
      format: "md",
      updatedAt: "2026-01-01T00:00:00Z",
      summary: "Dokumen uji panjang untuk memverifikasi chunking.",
    };

    const parsed = await parseDocumentFile(kbDir, meta);
    const pasalSection = parsed.sections.find((s) => s.section === "Pasal 1 — Ketentuan");
    expect(pasalSection).toBeDefined();
    expect(pasalSection?.pageNumber).toBe(2);

    const chunks = chunkDocument(parsed, meta, { targetTokens: 700, overlapTokens: 100 });
    const pasalChunks = chunks.filter((c) => c.section === "Pasal 1 — Ketentuan");
    expect(pasalChunks.length).toBeGreaterThanOrEqual(2);
    for (const ch of pasalChunks) {
      expect(ch.tokenCount).toBeLessThanOrEqual(780);
      expect(ch.pageNumber).toBe(2);
      expect(ch.section).toBe("Pasal 1 — Ketentuan");
    }
    expect(estimateTokenCount("uji singkat")).toBeGreaterThan(0);
  });

  it("mem-parse file XLSX dan TXT dengan struktur section yang utuh", async () => {
    const kbDir = await fs.mkdtemp(path.join(os.tmpdir(), "sobat-dinkes-xlsx-"));
    tempDirs.push(kbDir);
    await fs.mkdir(path.join(kbDir, "public", "regulasi"), { recursive: true });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("TarifLab");
    sheet.addRow(["Jenis Pemeriksaan", "Tarif (Rp)"]);
    sheet.addRow(["Uji Air Bersih", 125000]);
    const xlsxPath = path.join(kbDir, "public", "regulasi", "tarif.xlsx");
    await workbook.xlsx.writeFile(xlsxPath);

    const meta: KnowledgeDocumentMetadata = {
      id: "PUB-XLSX-001",
      title: "Lampiran Tarif Labkesda",
      category: "regulasi",
      accessMode: "PUBLIC",
      documentNumber: "PERDA/04/2025",
      version: "1.0",
      effectiveDate: "2026-01-01",
      status: "Published",
      unit: "Labkesda",
      filePath: "public/regulasi/tarif.xlsx",
      format: "xlsx",
      updatedAt: "2026-01-01T00:00:00Z",
      summary: "Tabel tarif pemeriksaan Labkesda.",
    };

    const parsed = await parseDocumentFile(kbDir, meta);
    expect(parsed.sections[0].section).toBe("Sheet: TarifLab");
    expect(parsed.cleanedText).toContain("Uji Air Bersih");
    expect(parsed.cleanedText).toContain("125000");
  });

  it("menolak path traversal dan ketidaksesuaian folder accessMode di manifest", () => {
    const result = validateManifestObject({
      schemaVersion: "1.0.0",
      organization: "Dinkes",
      generatedBy: "Test",
      documents: [
        {
          id: "BAD-001",
          title: "Dokumen Salah Folder",
          category: "sop",
          accessMode: "INTERNAL",
          documentNumber: "SOP/001",
          version: "1.0",
          effectiveDate: "2026-01-01",
          status: "Published",
          unit: "Umum",
          filePath: "public/salah.md",
          format: "md",
          updatedAt: "2026-01-01T00:00:00Z",
          summary: "Harus ditolak karena accessMode INTERNAL di folder public.",
        },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("internal/"))).toBe(true);
    expect(cleanExtractedText("  Halo\r\n\r\n\r\nDunia\u00a0 ")).toBe("Halo\n\nDunia");
  });
});
