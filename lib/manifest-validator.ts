import { z } from "zod";
import type { KnowledgeManifest } from "@/types";

export const documentMetadataSchema = z.object({
  id: z
    .string()
    .min(3, "Document ID minimal 3 karakter")
    .regex(/^[A-Z0-9-]+$/, "Document ID hanya boleh huruf kapital, angka, dan tanda hubung"),
  title: z.string().min(5, "Nama dokumen minimal 5 karakter"),
  category: z.enum(["sop", "regulasi", "administrasi", "template", "pelayanan", "faq"]),
  accessMode: z.enum(["INTERNAL", "PUBLIC"]),
  documentNumber: z.string().min(3, "Nomor dokumen wajib diisi"),
  version: z.string().min(1, "Versi dokumen wajib diisi"),
  effectiveDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal berlaku harus berformat YYYY-MM-DD"),
  status: z.enum(["Published", "Draft", "Archived"]),
  unit: z.string().min(2, "Unit kerja wajib diisi"),
  filePath: z
    .string()
    .min(3)
    .refine((val) => !val.includes("..") && !val.startsWith("/"), {
      message: "filePath harus berupa path relatif yang aman di dalam knowledge-base/",
    }),
  format: z.enum(["md", "txt", "pdf", "docx", "xlsx"]),
  updatedAt: z.string().min(10, "updatedAt harus berformat ISO timestamp"),
  summary: z.string().min(10, "Ringkasan dokumen minimal 10 karakter"),
  tags: z.array(z.string()).optional(),
  isScannedPdf: z.boolean().optional(),
  supersedes: z.string().optional(),
});

export const knowledgeManifestSchema = z.object({
  schemaVersion: z.string().min(1),
  organization: z.string().min(2),
  generatedBy: z.string().min(2),
  documents: z.array(documentMetadataSchema).min(1, "Manifest harus memiliki minimal 1 dokumen"),
});

export interface ManifestValidationResult {
  valid: boolean;
  manifest?: KnowledgeManifest;
  errors: string[];
  warnings: string[];
}

export function validateManifestObject(raw: unknown): ManifestValidationResult {
  const parsed = knowledgeManifestSchema.safeParse(raw);
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(`${issue.path.join(".")}: ${issue.message}`);
    }
    return { valid: false, errors, warnings };
  }

  const manifest = parsed.data as KnowledgeManifest;
  const seenIds = new Set<string>();
  const seenPaths = new Set<string>();

  for (const doc of manifest.documents) {
    if (seenIds.has(doc.id)) {
      errors.push(`Duplikasi Document ID ditemukan: ${doc.id}`);
    }
    seenIds.add(doc.id);

    if (seenPaths.has(doc.filePath)) {
      errors.push(`Duplikasi filePath ditemukan: ${doc.filePath}`);
    }
    seenPaths.add(doc.filePath);

    const expectedPrefix = doc.accessMode === "INTERNAL" ? "internal/" : "public/";
    if (!doc.filePath.startsWith(expectedPrefix)) {
      errors.push(
        `Dokumen ${doc.id} memiliki accessMode=${doc.accessMode} tetapi filePath (${doc.filePath}) tidak berada di folder ${expectedPrefix}`
      );
    }

    if (!doc.filePath.toLowerCase().endsWith(`.${doc.format}`)) {
      warnings.push(
        `Dokumen ${doc.id}: ekstensi filePath (${doc.filePath}) berbeda dengan format (${doc.format})`
      );
    }
  }

  return {
    valid: errors.length === 0,
    manifest: errors.length === 0 ? manifest : undefined,
    errors,
    warnings,
  };
}
