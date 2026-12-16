import React from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Cpu,
  Clock,
  Lock,
  ArrowLeft,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { getServerSession } from "@/lib/access-control";
import { getKnowledgeSummaryForRole } from "@/lib/knowledge-engine";

export const dynamic = "force-dynamic";

export default async function ProcessingStatusPage() {
  const session = await getServerSession();

  let summary = null;
  let loadError: string | null = null;
  try {
    summary = getKnowledgeSummaryForRole(session.role);
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Gagal memuat status pemrosesan.";
  }

  return (
    <>
      <Navbar
        role={session.role}
        username={session.username}
        authenticated={session.authenticated}
      />
      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link
              href="/knowledge"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-dinkes-700 hover:underline mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali ke Dashboard Knowledge Base
            </Link>
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
              <Activity className="w-6 h-6 text-dinkes-600" />
              Status Pemrosesan Knowledge Base
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Ringkasan hasil pipeline ekstraksi, chunking, dan pembuatan vektor embedding lokal sebelum deployment.
            </p>
          </div>
        </div>

        {session.role === "GUEST" && (
          <div className="rounded-2xl bg-dinkes-50 border border-dinkes-200 p-4 flex items-start gap-3 text-xs sm:text-sm text-dinkes-900">
            <Lock className="w-4 h-4 mt-0.5 shrink-0 text-dinkes-600" />
            <p>
              Anda melihat laporan pemrosesan untuk dokumen <strong>PUBLIC</strong> saja. Login sebagai <strong>Admin KB</strong> untuk memantau seluruh dokumen internal, draft, arsip, serta dokumen gagal proses.
            </p>
          </div>
        )}

        {loadError || !summary ? (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-6 text-sm text-red-800">
            {loadError || "Index belum tersedia."}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-white border border-dinkes-100 p-5 shadow-sm space-y-1.5">
                <span className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-dinkes-600" />
                  Konfigurasi Embedding
                </span>
                <p className="text-base font-bold text-slate-900">
                  {summary.embeddingModel} ({summary.embeddingDimensions}d)
                </p>
                <p className="text-xs">
                  Mode aktual:{" "}
                  <span
                    className={`font-semibold px-2 py-0.5 rounded-full ${
                      summary.embeddingMode === "gemini-embedding-001"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {summary.embeddingMode}
                  </span>
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-dinkes-100 p-5 shadow-sm space-y-1.5">
                <span className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-dinkes-600" />
                  Waktu Pembaruan Index
                </span>
                <p className="text-base font-bold text-slate-900">
                  {new Date(summary.generatedAt).toLocaleString("id-ID")}
                </p>
                <p className="text-xs text-slate-600">
                  Chunk target ~{summary.chunkTargetTokens} token (overlap {summary.chunkOverlapTokens})
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-dinkes-100 p-5 shadow-sm space-y-1.5">
                <span className="text-xs font-medium text-slate-500">Ringkasan Hasil Pipeline</span>
                <div className="flex flex-wrap gap-2 pt-1 text-xs font-semibold">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700">
                    Diproses: {summary.stats.publishedDocuments}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                    Dilewati: {summary.stats.skippedDocuments}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700">
                    Gagal: {summary.stats.failedDocuments}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-dinkes-100 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-dinkes-50/80 text-slate-700 border-b border-dinkes-100">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Dokumen</th>
                      <th className="px-4 py-3 font-semibold">Akses & Status</th>
                      <th className="px-4 py-3 font-semibold">Versi</th>
                      <th className="px-4 py-3 font-semibold">Hasil Pipeline</th>
                      <th className="px-4 py-3 font-semibold">Chunks / Token</th>
                      <th className="px-4 py-3 font-semibold">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {summary.documents.map((doc) => (
                      <tr key={doc.documentId} className="hover:bg-dinkes-50/30">
                        <td className="px-4 py-3">
                          <Link
                            href={`/knowledge/${doc.documentId}`}
                            className="font-semibold text-dinkes-800 hover:underline block"
                          >
                            {doc.title}
                          </Link>
                          <span className="text-xs text-slate-500 font-mono">
                            {doc.documentId} • {doc.format.toUpperCase()}
                          </span>
                        </td>
                        <td className="px-4 py-3 space-y-1">
                          <span className="inline-block text-[11px] font-semibold px-2 py-0.5 rounded bg-sky-50 text-sky-700 mr-1">
                            {doc.accessMode}
                          </span>
                          <span className="inline-block text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                            {doc.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-700">v{doc.version}</td>
                        <td className="px-4 py-3">
                          {doc.state === "processed" ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold text-xs">
                              <CheckCircle2 className="w-4 h-4" />
                              Berhasil{doc.ocrUsed ? " (OCR)" : ""}
                            </span>
                          ) : doc.state === "skipped_non_published" ? (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-semibold text-xs">
                              <AlertTriangle className="w-4 h-4" />
                              Dilewati
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-red-700 font-semibold text-xs">
                              <XCircle className="w-4 h-4" />
                              Gagal
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {doc.chunkCount} chunks / {doc.totalTokens} tok
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 max-w-xs">
                          {doc.reason ||
                            (doc.warnings.length > 0 ? doc.warnings.join("; ") : "Siap digunakan")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </main>
    </>
  );
}
