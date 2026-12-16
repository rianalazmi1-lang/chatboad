import fs from "fs/promises";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import type { DocumentSection, KnowledgeDocumentMetadata, ParsedDocument } from "@/types";

const execFileAsync = promisify(execFile);

/**
 * Membersihkan teks hasil ekstraksi sambil mempertahankan struktur baris,
 * paragraf, dan penanda bagian/pasal.
 */
export function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .trim();
}

const HEADING_PATTERNS: RegExp[] = [
  /^#{1,4}\s+(.+)$/,
  /^(Pasal\s+\d+[A-Za-z]?(?:\s*[—\-–:]\s*.+)?)$/i,
  /^(Bagian\s+(?:[IVXLCDM]+|\d+|[A-Za-z]+)(?:\s*[—\-–:]\s*.+)?)$/i,
  /^(Bab\s+(?:[IVXLCDM]+|\d+)(?:\s*[—\-–:]\s*.+)?)$/i,
  /^\[(Bagian\s+[^\]]+)\]$/i,
];

const PAGE_MARKER_PATTERN = /^(?:<!--\s*page:\s*(\d+)\s*-->|\[Halaman\s+(\d+)\])$/i;

/**
 * Memecah teks bersih menjadi daftar DocumentSection dengan mempertahankan
 * judul bagian/pasal dan nomor halaman (jika tersedia).
 */
export function extractStructuredSections(
  cleanedText: string,
  defaultPageNumber?: number
): DocumentSection[] {
  const lines = cleanedText.split("\n");
  const sections: DocumentSection[] = [];
  let currentSection = "Bagian Umum";
  let currentPage: number | undefined = defaultPageNumber;
  let buffer: string[] = [];

  const flush = () => {
    const content = buffer.join("\n").trim();
    if (content.length > 0) {
      sections.push({
        section: currentSection,
        pageNumber: currentPage,
        content,
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();

    const pageMatch = trimmed.match(PAGE_MARKER_PATTERN);
    if (pageMatch) {
      flush();
      const pageStr = pageMatch[1] || pageMatch[2];
      currentPage = Number.parseInt(pageStr, 10);
      continue;
    }

    let matchedHeading: string | null = null;
    for (const pattern of HEADING_PATTERNS) {
      const m = trimmed.match(pattern);
      if (m) {
        matchedHeading = m[1].trim();
        break;
      }
    }

    if (matchedHeading) {
      flush();
      currentSection = matchedHeading;
      buffer.push(trimmed);
    } else {
      buffer.push(line);
    }
  }

  flush();
  return sections;
}

async function parseMarkdownOrText(filePath: string): Promise<{
  rawText: string;
  sections: DocumentSection[];
  totalPages?: number;
  ocrUsed: boolean;
  warnings: string[];
}> {
  const rawText = await fs.readFile(filePath, "utf-8");
  const cleaned = cleanExtractedText(rawText);
  const sections = extractStructuredSections(cleaned);
  return {
    rawText,
    sections,
    ocrUsed: false,
    warnings: [],
  };
}

async function parseDocx(filePath: string): Promise<{
  rawText: string;
  sections: DocumentSection[];
  ocrUsed: boolean;
  warnings: string[];
}> {
  const mammoth = await import("mammoth");
  const buffer = await fs.readFile(filePath);
  const result = await mammoth.extractRawText({ buffer });
  const rawText = result.value || "";
  const cleaned = cleanExtractedText(rawText);
  const warnings = result.messages.map((m) => `DOCX parser: ${m.message}`);
  const sections = extractStructuredSections(cleaned);
  return {
    rawText,
    sections,
    ocrUsed: false,
    warnings,
  };
}

async function parseXlsx(filePath: string): Promise<{
  rawText: string;
  sections: DocumentSection[];
  ocrUsed: boolean;
  warnings: string[];
}> {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);

  const sections: DocumentSection[] = [];
  const rawParts: string[] = [];

  workbook.eachSheet((worksheet) => {
    const rows: string[] = [];
    worksheet.eachRow({ includeEmpty: false }, (row) => {
      const values = Array.isArray(row.values) ? row.values.slice(1) : [];
      const cells = values.map((cell) => {
        if (cell === null || cell === undefined) return "";
        if (typeof cell === "object" && "text" in cell) {
          return String((cell as { text: unknown }).text ?? "").trim();
        }
        if (typeof cell === "object" && "result" in cell) {
          return String((cell as { result: unknown }).result ?? "").trim();
        }
        return String(cell).trim();
      });
      if (cells.some((c) => c.length > 0)) {
        rows.push(`| ${cells.join(" | ")} |`);
      }
    });

    const sheetText = cleanExtractedText(rows.join("\n"));
    if (sheetText) {
      rawParts.push(`## Sheet: ${worksheet.name}\n${sheetText}`);
      sections.push({
        section: `Sheet: ${worksheet.name}`,
        content: sheetText,
      });
    }
  });

  return {
    rawText: rawParts.join("\n\n"),
    sections,
    ocrUsed: false,
    warnings: [],
  };
}

async function runOfflineOcrOnImages(imagePaths: string[]): Promise<{
  pageTexts: Array<{ pageNumber: number; text: string }>;
  warnings: string[];
}> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("ind+eng").catch(async () => createWorker("eng"));
  const pageTexts: Array<{ pageNumber: number; text: string }> = [];
  const warnings: string[] = [];

  try {
    for (let i = 0; i < imagePaths.length; i++) {
      const imgPath = imagePaths[i];
      const {
        data: { text },
      } = await worker.recognize(imgPath);
      const cleaned = cleanExtractedText(text || "");
      if (!cleaned) {
        warnings.push(`OCR halaman ${i + 1} menghasilkan teks kosong (${path.basename(imgPath)}).`);
      }
      pageTexts.push({ pageNumber: i + 1, text: cleaned });
    }
  } finally {
    await worker.terminate();
  }

  return { pageTexts, warnings };
}

async function tryRasterizePdfWithPdftoppm(pdfPath: string, outDir: string): Promise<string[]> {
  await fs.mkdir(outDir, { recursive: true });
  const prefix = path.join(outDir, "page");
  await execFileAsync("pdftoppm", ["-png", "-r", "200", pdfPath, prefix]);
  const files = (await fs.readdir(outDir))
    .filter((f) => f.toLowerCase().endsWith(".png"))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((f) => path.join(outDir, f));
  return files;
}

async function parsePdf(
  filePath: string,
  metadata: KnowledgeDocumentMetadata
): Promise<{
  rawText: string;
  sections: DocumentSection[];
  totalPages?: number;
  ocrUsed: boolean;
  warnings: string[];
}> {
  const buffer = await fs.readFile(filePath);

  type PdfParseFn = (
    dataBuffer: Buffer,
    options?: {
      pagerender?: (pageData: {
        pageIndex: number;
        getTextContent: () => Promise<{ items: Array<{ str?: string }> }>;
      }) => Promise<string>;
    }
  ) => Promise<{ numpages: number; text: string }>;

  let pdfParse: PdfParseFn;
  try {
    const mod = await import("pdf-parse/lib/pdf-parse.js");
    pdfParse = (
      typeof mod === "function" ? mod : (mod as unknown as { default?: PdfParseFn }).default || mod
    ) as PdfParseFn;
  } catch {
    const mod = await import("pdf-parse");
    pdfParse = (
      typeof mod === "function" ? mod : (mod as unknown as { default?: PdfParseFn }).default || mod
    ) as PdfParseFn;
  }

  const pageMap = new Map<number, string>();
  const data = await pdfParse(buffer, {
    pagerender: async (pageData) => {
      const textContent = await pageData.getTextContent();
      const strings = textContent.items
        .map((item) => item.str ?? "")
        .filter(Boolean)
        .join(" ");
      const pageNum = (pageData.pageIndex ?? 0) + 1;
      pageMap.set(pageNum, cleanExtractedText(strings));
      return `[Halaman ${pageNum}]\n${strings}\n`;
    },
  });

  const combinedText = cleanExtractedText(data.text || "");
  const warnings: string[] = [];

  // Deteksi PDF hasil scan jika teks terekstrak sangat sedikit atau ditandai isScannedPdf
  const looksScanned = Boolean(metadata.isScannedPdf) || combinedText.length < 40;
  if (looksScanned) {
    // 1) Cek folder pendamping offline OCR (<namafile>.ocr-pages/*.png|jpg)
    const companionOcrDir = `${filePath}.ocr-pages`;
    let ocrImages: string[] = [];
    let tempDirCreated: string | null = null;

    try {
      const entries = await fs.readdir(companionOcrDir);
      ocrImages = entries
        .filter((f) => /\.(png|jpe?g|bmp|tiff?)$/i.test(f))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        .map((f) => path.join(companionOcrDir, f));
    } catch {
      // Tidak ada folder pendamping; coba rasterisasi offline dengan pdftoppm jika tersedia di sistem
      try {
        const tmpDir = path.join(
          path.dirname(filePath),
          `.ocr-tmp-${path.basename(filePath, path.extname(filePath))}`
        );
        ocrImages = await tryRasterizePdfWithPdftoppm(filePath, tmpDir);
        tempDirCreated = tmpDir;
      } catch {
        warnings.push(
          "PDF terdeteksi sebagai hasil scan. Untuk OCR offline penuh, sediakan gambar halaman di '<file>.ocr-pages/*.png' atau pasang utility 'pdftoppm' (Poppler) agar Tesseract OCR dapat merasterisasi halaman PDF."
        );
      }
    }

    if (ocrImages.length > 0) {
      const ocrResult = await runOfflineOcrOnImages(ocrImages);
      warnings.push(...ocrResult.warnings);
      if (tempDirCreated) {
        await fs.rm(tempDirCreated, { recursive: true, force: true }).catch(() => undefined);
      }

      const ocrSections: DocumentSection[] = [];
      const ocrRawParts: string[] = [];
      for (const page of ocrResult.pageTexts) {
        if (!page.text) continue;
        ocrRawParts.push(`[Halaman ${page.pageNumber}]\n${page.text}`);
        ocrSections.push(...extractStructuredSections(page.text, page.pageNumber));
      }

      return {
        rawText: ocrRawParts.join("\n\n"),
        sections: ocrSections,
        totalPages: ocrResult.pageTexts.length,
        ocrUsed: true,
        warnings,
      };
    }
  }

  const sections: DocumentSection[] = [];
  if (pageMap.size > 0) {
    const sortedPages = [...pageMap.entries()].sort((a, b) => a[0] - b[0]);
    for (const [pageNumber, pageText] of sortedPages) {
      if (!pageText) continue;
      sections.push(...extractStructuredSections(pageText, pageNumber));
    }
  } else {
    sections.push(...extractStructuredSections(combinedText, 1));
  }

  return {
    rawText: combinedText,
    sections,
    totalPages: data.numpages,
    ocrUsed: false,
    warnings,
  };
}

/**
 * Mengekstrak dan membersihkan dokumen sumber sesuai format yang didukung:
 * Markdown, TXT, PDF (termasuk dukungan OCR offline untuk PDF scan), DOCX, dan XLSX.
 */
export async function parseDocumentFile(
  knowledgeBaseDir: string,
  metadata: KnowledgeDocumentMetadata
): Promise<ParsedDocument> {
  const fullPath = path.resolve(knowledgeBaseDir, metadata.filePath);
  const resolvedKbDir = path.resolve(knowledgeBaseDir);
  if (!fullPath.startsWith(resolvedKbDir + path.sep)) {
    throw new Error(`Akses path di luar knowledge-base ditolak: ${metadata.filePath}`);
  }

  let parsed: {
    rawText: string;
    sections: DocumentSection[];
    totalPages?: number;
    ocrUsed: boolean;
    warnings: string[];
  };

  switch (metadata.format) {
    case "md":
    case "txt":
      parsed = await parseMarkdownOrText(fullPath);
      break;
    case "docx":
      parsed = await parseDocx(fullPath);
      break;
    case "xlsx":
      parsed = await parseXlsx(fullPath);
      break;
    case "pdf":
      parsed = await parsePdf(fullPath, metadata);
      break;
    default: {
      const exhaustiveCheck: never = metadata.format;
      throw new Error(`Format dokumen tidak didukung: ${String(exhaustiveCheck)}`);
    }
  }

  const cleanedText = cleanExtractedText(parsed.rawText);
  if (!cleanedText) {
    throw new Error(
      `Dokumen ${metadata.id} (${metadata.filePath}) tidak menghasilkan teks setelah ekstraksi.`
    );
  }

  return {
    documentId: metadata.id,
    rawText: parsed.rawText,
    cleanedText,
    sections:
      parsed.sections.length > 0
        ? parsed.sections
        : [{ section: "Dokumen Utama", pageNumber: 1, content: cleanedText }],
    totalPages: parsed.totalPages,
    ocrUsed: parsed.ocrUsed,
    warnings: parsed.warnings,
  };
}
