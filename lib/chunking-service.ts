import type { DocumentSection, KnowledgeChunk, KnowledgeDocumentMetadata, ParsedDocument } from "@/types";
import { APP_CONFIG } from "./config";

/**
 * Mengestimasi jumlah token teks bahasa Indonesia/Inggris secara konsisten.
 * Rata-rata ~1.35 token per kata atau ~4 karakter per token; mengambil nilai maksimum
 * menjaga agar potongan tidak melebihi batas token model.
 */
export function estimateTokenCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const wordCount = trimmed.split(/\s+/).length;
  const byWords = Math.ceil(wordCount * 1.35);
  const byChars = Math.ceil(trimmed.length / 4.2);
  return Math.max(byWords, byChars);
}

function splitParagraphs(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

function splitLongParagraph(paragraph: string, maxTokens: number): string[] {
  if (estimateTokenCount(paragraph) <= maxTokens) {
    return [paragraph];
  }
  const sentences = paragraph
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length <= 1) {
    const words = paragraph.split(/\s+/);
    const pieces: string[] = [];
    let current: string[] = [];
    for (const word of words) {
      const candidate = [...current, word].join(" ");
      if (current.length > 0 && estimateTokenCount(candidate) > maxTokens) {
        pieces.push(current.join(" "));
        current = [word];
      } else {
        current.push(word);
      }
    }
    if (current.length > 0) pieces.push(current.join(" "));
    return pieces;
  }

  const pieces: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (current && estimateTokenCount(candidate) > maxTokens) {
      pieces.push(current);
      if (estimateTokenCount(sentence) > maxTokens) {
        pieces.push(...splitLongParagraph(sentence, maxTokens));
        current = "";
      } else {
        current = sentence;
      }
    } else {
      current = candidate;
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

function takeTailOverlap(text: string, overlapTokens: number): string {
  if (overlapTokens <= 0 || !text.trim()) return "";
  const words = text.trim().split(/\s+/);
  const targetWords = Math.max(10, Math.floor(overlapTokens / 1.35));
  if (words.length <= targetWords) return text.trim();
  return words.slice(words.length - targetWords).join(" ");
}

export interface ChunkingOptions {
  targetTokens?: number;
  overlapTokens?: number;
}

/**
 * Memecah dokumen terstruktur menjadi potongan (chunks) berukuran ~700 token
 * dengan overlap ~100 token sambil mempertahankan metadata bagian/pasal dan nomor halaman.
 */
export function chunkDocument(
  parsed: ParsedDocument,
  metadata: KnowledgeDocumentMetadata,
  options: ChunkingOptions = {}
): Omit<KnowledgeChunk, "embedding">[] {
  const targetTokens = options.targetTokens ?? APP_CONFIG.chunkTargetTokens;
  const overlapTokens = options.overlapTokens ?? APP_CONFIG.chunkOverlapTokens;

  const sections: DocumentSection[] =
    parsed.sections.length > 0
      ? parsed.sections
      : [{ section: "Dokumen Utama", content: parsed.cleanedText }];

  const result: Omit<KnowledgeChunk, "embedding">[] = [];
  let chunkIndex = 0;

  for (const sec of sections) {
    const rawParagraphs = splitParagraphs(sec.content);
    const units = rawParagraphs.flatMap((p) => splitLongParagraph(p, targetTokens));
    if (units.length === 0) continue;

    let buffer = "";
    for (const unit of units) {
      const candidate = buffer ? `${buffer}\n\n${unit}` : unit;
      if (buffer && estimateTokenCount(candidate) > targetTokens) {
        result.push({
          chunkId: `${metadata.id}#chunk-${String(chunkIndex).padStart(3, "0")}`,
          documentId: metadata.id,
          documentTitle: metadata.title,
          documentNumber: metadata.documentNumber,
          category: metadata.category,
          accessMode: metadata.accessMode,
          version: metadata.version,
          effectiveDate: metadata.effectiveDate,
          status: metadata.status,
          unit: metadata.unit,
          pageNumber: sec.pageNumber,
          section: sec.section,
          chunkIndex,
          tokenCount: estimateTokenCount(buffer),
          content: buffer,
        });
        chunkIndex += 1;

        const overlapText = takeTailOverlap(buffer, overlapTokens);
        buffer = overlapText ? `${overlapText}\n\n${unit}` : unit;
      } else {
        buffer = candidate;
      }
    }

    if (buffer.trim()) {
      result.push({
        chunkId: `${metadata.id}#chunk-${String(chunkIndex).padStart(3, "0")}`,
        documentId: metadata.id,
        documentTitle: metadata.title,
        documentNumber: metadata.documentNumber,
        category: metadata.category,
        accessMode: metadata.accessMode,
        version: metadata.version,
        effectiveDate: metadata.effectiveDate,
        status: metadata.status,
        unit: metadata.unit,
        pageNumber: sec.pageNumber,
        section: sec.section,
        chunkIndex,
        tokenCount: estimateTokenCount(buffer),
        content: buffer,
      });
      chunkIndex += 1;
    }
  }

  return result;
}
