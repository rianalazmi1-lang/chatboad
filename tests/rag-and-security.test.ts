import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { cosineSimilarity } from "@/lib/vector-math";
import { buildOfflineFallbackEmbedding } from "@/lib/embedding-service";
import { retrieveRelevantChunks, mapRetrievedToReferences } from "@/lib/retrieval-service";
import {
  getAuthorizedDocuments,
  getAuthorizedDocumentDetail,
  getEligibleChunksForMode,
} from "@/lib/knowledge-engine";
import {
  authenticateCredentials,
  canAccessChatMode,
  createSessionToken,
  verifySessionToken,
} from "@/lib/access-control";
import { ChatEngineError, executeChatPipeline } from "@/lib/chat-engine";
import { checkRateLimit } from "@/lib/rate-limit";
import { buildSystemPrompt } from "@/lib/system-prompt";
import type { KnowledgeBaseIndex } from "@/types";

function createMockIndex(): KnowledgeBaseIndex {
  const sipText =
    "Persyaratan Rekomendasi Surat Izin Praktik (SIP) tenaga kesehatan: KTP, STR aktif, ijazah, surat sehat, surat tempat praktik. Biaya Rp 0 (Gratis), selesai 5 hari kerja.";
  const cutiTextV2 =
    "SOP Pengajuan Cuti Tahunan ASN Versi 2.0: diajukan melalui SIMPEG-Dinkes minimal 5 hari kerja sebelumnya, maksimal 12 hari kerja per tahun.";
  const cutiTextV1 =
    "SOP Pengajuan Cuti ASN Versi 1.0 Arsip: menggunakan formulir kertas rangkap tiga diajukan 7 hari kerja sebelumnya.";
  const draftLemburText =
    "Rancangan Pedoman Lembur 2027 Status Draft: dokumen belum disahkan dan tidak boleh dipakai.";

  return {
    schemaVersion: "1.0.0",
    appName: "Sobat Dinkes",
    generatedAt: "2026-12-16T00:00:00.000Z",
    embeddingModel: "gemini-embedding-001",
    embeddingDimensions: 768,
    embeddingMode: "gemini-embedding-001",
    chunkTargetTokens: 700,
    chunkOverlapTokens: 100,
    scope: "full",
    stats: {
      totalManifestDocuments: 4,
      publishedDocuments: 2,
      processedDocuments: 2,
      skippedDocuments: 2,
      failedDocuments: 0,
      totalChunks: 4,
      internalChunks: 3,
      publicChunks: 1,
    },
    documents: [
      {
        documentId: "PUB-PEL-001",
        title: "Standar Pelayanan SIP Tenaga Kesehatan",
        accessMode: "PUBLIC",
        status: "Published",
        version: "2.1",
        documentNumber: "SK-KADINKES/440/108/2026",
        category: "pelayanan",
        unit: "Bidang SDK",
        effectiveDate: "2026-02-01",
        format: "md",
        filePath: "public/pelayanan/layanan-surat-izin-praktik-nakes.md",
        updatedAt: "2026-02-18T13:45:00+07:00",
        processedAt: "2026-12-16T00:00:00.000Z",
        state: "processed",
        chunkCount: 1,
        totalTokens: 40,
        ocrUsed: false,
        warnings: [],
      },
      {
        documentId: "INT-SOP-001",
        title: "SOP Pengajuan Cuti ASN",
        accessMode: "INTERNAL",
        status: "Published",
        version: "2.0",
        documentNumber: "SOP/DINKES/KP/014/2026",
        category: "sop",
        unit: "Subbagian Umum dan Kepegawaian",
        effectiveDate: "2026-01-15",
        format: "md",
        filePath: "internal/sop/sop-cuti-asn-v2.md",
        updatedAt: "2026-02-01T08:30:00+07:00",
        processedAt: "2026-12-16T00:00:00.000Z",
        state: "processed",
        chunkCount: 1,
        totalTokens: 35,
        ocrUsed: false,
        warnings: [],
      },
      {
        documentId: "INT-SOP-001-V1",
        title: "SOP Pengajuan Cuti ASN (Versi Lama)",
        accessMode: "INTERNAL",
        status: "Archived",
        version: "1.0",
        documentNumber: "SOP/DINKES/KP/014/2024",
        category: "sop",
        unit: "Subbagian Umum dan Kepegawaian",
        effectiveDate: "2024-02-01",
        format: "md",
        filePath: "internal/sop/sop-cuti-asn-v1.md",
        updatedAt: "2024-02-01T08:00:00+07:00",
        processedAt: "2026-12-16T00:00:00.000Z",
        state: "skipped_non_published",
        chunkCount: 0,
        totalTokens: 0,
        ocrUsed: false,
        reason: "Status Archived",
        warnings: [],
      },
      {
        documentId: "INT-ADM-002",
        title: "Rancangan Pedoman Lembur 2027",
        accessMode: "INTERNAL",
        status: "Draft",
        version: "0.9",
        documentNumber: "DRAFT/DINKES/KP/099/2026",
        category: "administrasi",
        unit: "Subbagian Keuangan",
        effectiveDate: "2027-01-01",
        format: "md",
        filePath: "internal/administrasi/draft-pedoman-lembur-2027.md",
        updatedAt: "2026-11-10T11:00:00+07:00",
        processedAt: "2026-12-16T00:00:00.000Z",
        state: "skipped_non_published",
        chunkCount: 0,
        totalTokens: 0,
        ocrUsed: false,
        reason: "Status Draft",
        warnings: [],
      },
    ],
    chunks: [
      {
        chunkId: "PUB-PEL-001#chunk-000",
        documentId: "PUB-PEL-001",
        documentTitle: "Standar Pelayanan SIP Tenaga Kesehatan",
        documentNumber: "SK-KADINKES/440/108/2026",
        category: "pelayanan",
        accessMode: "PUBLIC",
        version: "2.1",
        effectiveDate: "2026-02-01",
        status: "Published",
        unit: "Bidang SDK",
        pageNumber: 1,
        section: "Bagian 1 — Persyaratan",
        chunkIndex: 0,
        tokenCount: 40,
        content: sipText,
        embedding: buildOfflineFallbackEmbedding(sipText, 768),
      },
      {
        chunkId: "INT-SOP-001#chunk-000",
        documentId: "INT-SOP-001",
        documentTitle: "SOP Pengajuan Cuti ASN",
        documentNumber: "SOP/DINKES/KP/014/2026",
        category: "sop",
        accessMode: "INTERNAL",
        version: "2.0",
        effectiveDate: "2026-01-15",
        status: "Published",
        unit: "Subbagian Umum dan Kepegawaian",
        pageNumber: 2,
        section: "Pasal 2 — Persyaratan Pengajuan Cuti Tahunan",
        chunkIndex: 0,
        tokenCount: 35,
        content: cutiTextV2,
        embedding: buildOfflineFallbackEmbedding(cutiTextV2, 768),
      },
      {
        // Uji pertahanan berlapis: bahkan jika chunk Archived ada di array, retrieval wajib menolaknya
        chunkId: "INT-SOP-001-V1#chunk-000",
        documentId: "INT-SOP-001-V1",
        documentTitle: "SOP Pengajuan Cuti ASN (Versi Lama)",
        documentNumber: "SOP/DINKES/KP/014/2024",
        category: "sop",
        accessMode: "INTERNAL",
        version: "1.0",
        effectiveDate: "2024-02-01",
        status: "Archived",
        unit: "Subbagian Umum dan Kepegawaian",
        pageNumber: 1,
        section: "Bagian 1 — Pengajuan Manual",
        chunkIndex: 0,
        tokenCount: 25,
        content: cutiTextV1,
        embedding: buildOfflineFallbackEmbedding(cutiTextV1, 768),
      },
      {
        chunkId: "INT-ADM-002#chunk-000",
        documentId: "INT-ADM-002",
        documentTitle: "Rancangan Pedoman Lembur 2027",
        documentNumber: "DRAFT/DINKES/KP/099/2026",
        category: "administrasi",
        accessMode: "INTERNAL",
        version: "0.9",
        effectiveDate: "2027-01-01",
        status: "Draft",
        unit: "Subbagian Keuangan",
        pageNumber: 1,
        section: "Catatan",
        chunkIndex: 0,
        tokenCount: 20,
        content: draftLemburText,
        embedding: buildOfflineFallbackEmbedding(draftLemburText, 768),
      },
    ],
  };
}

describe("Vector Math & Embedding", () => {
  it("menghitung cosine similarity dengan benar dan menghasilkan dimensi 768", () => {
    const a = buildOfflineFallbackEmbedding("persyaratan izin praktik sip tenaga kesehatan", 768);
    const b = buildOfflineFallbackEmbedding("syarat rekomendasi surat izin praktik sip", 768);
    const c = buildOfflineFallbackEmbedding("tarif laboratorium air bersih", 768);

    expect(a).toHaveLength(768);
    expect(cosineSimilarity(a, a)).toBeCloseTo(1, 5);
    expect(cosineSimilarity(a, b)).toBeGreaterThan(cosineSimilarity(a, c));
  });
});

describe("Access Control, RBAC & Filter Status/Versi", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.AUTH_SECRET = "test-secret-key-minimum-16-chars";
    process.env.ADMIN_USERNAME = "admin.test";
    process.env.ADMIN_PASSWORD = "AdminPassword!2026";
    process.env.ASN_USERNAME = "asn.test";
    process.env.ASN_PASSWORD = "AsnPassword!2026";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("tidak pernah mengirimkan chunk INTERNAL maupun dokumen non-Published ke mode PUBLIC", () => {
    const mockIdx = createMockIndex();
    const publicEligible = getEligibleChunksForMode("PUBLIC", mockIdx);

    expect(publicEligible.every((c) => c.accessMode === "PUBLIC")).toBe(true);
    expect(publicEligible.every((c) => c.status === "Published")).toBe(true);
    expect(publicEligible.map((c) => c.documentId)).toEqual(["PUB-PEL-001"]);
  });

  it("mengecualikan dokumen Draft dan Archived (versi lama) pada mode INTERNAL", () => {
    const mockIdx = createMockIndex();
    const internalEligible = getEligibleChunksForMode("INTERNAL", mockIdx);

    const ids = internalEligible.map((c) => c.documentId);
    expect(ids).toContain("INT-SOP-001");
    expect(ids).not.toContain("INT-SOP-001-V1");
    expect(ids).not.toContain("INT-ADM-002");
  });

  it("memfilter inventaris dan detail dokumen berdasarkan peran (GUEST vs ASN vs ADMIN)", () => {
    const mockIdx = createMockIndex();

    const guestDocs = getAuthorizedDocuments("GUEST", mockIdx);
    expect(guestDocs.map((d) => d.documentId)).toEqual(["PUB-PEL-001"]);
    expect(getAuthorizedDocumentDetail("INT-SOP-001", "GUEST", mockIdx)).toBeNull();

    const asnDocs = getAuthorizedDocuments("ASN", mockIdx);
    expect(asnDocs.map((d) => d.documentId)).toEqual(["PUB-PEL-001", "INT-SOP-001"]);
    expect(getAuthorizedDocumentDetail("INT-ADM-002", "ASN", mockIdx)).toBeNull();

    const adminDocs = getAuthorizedDocuments("ADMIN", mockIdx);
    expect(adminDocs).toHaveLength(4);
    expect(getAuthorizedDocumentDetail("INT-ADM-002", "ADMIN", mockIdx)).not.toBeNull();
  });

  it("memverifikasi login kredensial, token HMAC-SHA256, dan menolak token yang dimodifikasi", () => {
    const authAdmin = authenticateCredentials("admin.test", "AdminPassword!2026");
    expect(authAdmin).toEqual({ ok: true, username: "admin.test", role: "ADMIN" });

    const authBad = authenticateCredentials("admin.test", "salah");
    expect(authBad.ok).toBe(false);

    const token = createSessionToken("asn.test", "ASN");
    const verified = verifySessionToken(token);
    expect(verified.authenticated).toBe(true);
    expect(verified.role).toBe("ASN");

    const tampered = `${token.slice(0, -2)}xx`;
    expect(verifySessionToken(tampered).authenticated).toBe(false);
    expect(canAccessChatMode("GUEST", "INTERNAL")).toBe(false);
    expect(canAccessChatMode("ASN", "INTERNAL")).toBe(true);
  });
});

describe("RAG Chat Pipeline, Referensi Sumber, Validasi, & Penanganan Error", () => {
  it("mengembalikan jawaban beserta referensi sumber dan halaman/bagian saat dokumen relevan ditemukan", async () => {
    const mockIdx = createMockIndex();

    const response = await executeChatPipeline(
      { message: "Apa persyaratan SIP tenaga kesehatan?", mode: "PUBLIC" },
      "GUEST",
      {
        loadIndex: () => mockIdx,
        embedQuery: async (q) => buildOfflineFallbackEmbedding(q, 768),
        generateAnswer: async ({ retrieved }) => ({
          answer: `Berdasarkan ${retrieved[0].chunk.documentTitle}, persyaratan meliputi KTP dan STR aktif.`,
          model: "gemini-2.5-flash",
        }),
      }
    );

    expect(response.foundRelevantSources).toBe(true);
    expect(response.sources.length).toBeGreaterThan(0);
    expect(response.sources.length).toBeLessThanOrEqual(5);
    expect(response.sources[0].documentNumber).toBe("SK-KADINKES/440/108/2026");
    expect(response.sources[0].version).toBe("2.1");
    expect(response.sources[0].pageNumber).toBe(1);
    expect(response.sources[0].section).toContain("Persyaratan");
  });

  it("menolak akses mode INTERNAL untuk pengguna GUEST (401)", async () => {
    const mockIdx = createMockIndex();

    await expect(
      executeChatPipeline(
        { message: "Bagaimana prosedur cuti ASN?", mode: "INTERNAL" },
        "GUEST",
        {
          loadIndex: () => mockIdx,
          embedQuery: async (q) => buildOfflineFallbackEmbedding(q, 768),
        }
      )
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      statusCode: 401,
    });
  });

  it("mengembalikan pernyataan 'belum ditemukan' tanpa mengarang jika tidak ada chunk relevan", async () => {
    const mockIdx = createMockIndex();

    const response = await executeChatPipeline(
      { message: "Berapa harga tiket pesawat ke bulan?", mode: "PUBLIC" },
      "GUEST",
      {
        loadIndex: () => mockIdx,
        embedQuery: async () => new Array<number>(768).fill(0),
      }
    );

    expect(response.foundRelevantSources).toBe(false);
    expect(response.sources).toEqual([]);
    expect(response.answer.toLowerCase()).toContain("belum ditemukan");
  });

  it("menangani validasi input tidak valid dan error Gemini API dengan aman", async () => {
    const mockIdx = createMockIndex();

    await expect(
      executeChatPipeline({ message: "a", mode: "PUBLIC" }, "GUEST", {
        loadIndex: () => mockIdx,
      })
    ).rejects.toBeInstanceOf(ChatEngineError);

    await expect(
      executeChatPipeline(
        { message: "Apa persyaratan SIP tenaga kesehatan?", mode: "PUBLIC" },
        "GUEST",
        {
          loadIndex: () => mockIdx,
          embedQuery: async () => {
            throw new Error("GEMINI_API_KEY invalid");
          },
        }
      )
    ).rejects.toMatchObject({
      code: "GEMINI_API_ERROR",
      statusCode: 502,
    });
  });

  it("membatasi maksimal 5 chunk terbaik dan menerapkan rate limiting", () => {
    const mockIdx = createMockIndex();
    const qVec = buildOfflineFallbackEmbedding("persyaratan izin praktik sip", 768);
    const retrieved = retrieveRelevantChunks(qVec, "PUBLIC", {
      topK: 10,
      minSimilarity: 0,
      indexOverride: mockIdx,
    });
    expect(retrieved.length).toBeLessThanOrEqual(5);
    expect(mapRetrievedToReferences(retrieved)[0].documentId).toBe("PUB-PEL-001");

    const id = `rate-test-${Date.now()}`;
    expect(checkRateLimit(id, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(id, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(id, 2, 60_000).allowed).toBe(false);
  });

  it("menyertakan aturan anti-halusinasi dan pertahanan prompt injection pada system prompt", () => {
    const prompt = buildSystemPrompt("PUBLIC");
    expect(prompt).toContain("JANGAN mengarang");
    expect(prompt).toContain("DATA REFERENSI YANG TIDAK TEPERCAYA");
    expect(prompt).toContain("belum ditemukan");
  });
});
