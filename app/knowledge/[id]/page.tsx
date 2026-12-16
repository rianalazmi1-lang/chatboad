import React from "react";
import Link from "next/link";
import { ArrowLeft, FileText, Layers, ShieldAlert, Calendar, Building2, Tag } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { getServerSession } from "@/lib/access-control";
import { getAuthorizedDocumentDetail } from "@/lib/knowledge-engine";

export const dynamic = "force-dynamic";

export default async function DocumentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getServerSession();

  let detail = null;
  let errorMsg: string | null = null;
  try {
    detail = getAuthorizedDocumentDetail(id, session.role);
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : "Gagal memuat detail dokumen.";
  }

  return (
    <>
      <Navbar
        role={session.role}
        username={session.username}
        authenticated={session.authenticated}
      />
      <main className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
        <Link
          href="/knowledge"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-dinkes-700 hover:text-dinkes-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Knowledge Base
        </Link>

        {errorMsg || !detail ? (
          <div className="rounded-2xl bg-white border border-red-200 p-8 text-center space-y-3 shadow-sm">
            <ShieldAlert className="w-10 h-10 text-red-500 mx-auto" />
            <h1 className="text-lg font-bold text-slate-900">
              Dokumen Tidak Ditemukan atau Akses Ditolak
            </h1>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              {errorMsg ||
                "Dokumen yang diminta tidak tersedia pada index atau memerlukan hak akses ASN / Admin."}
            </p>
          </div>
        ) : (
          <>
            <section className="rounded-2xl bg-white border border-dinkes-100 p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-lg bg-dinkes-50 text-dinkes-800 border border-dinkes-200">
                  {detail.document.documentId}
                </span>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                  {detail.document.accessMode}
                </span>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {detail.document.status}
                </span>
                <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 uppercase">
                  {detail.document.category} • {detail.document.format}
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                {detail.document.title}
              </h1>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 text-xs text-slate-700">
                <div className="p-3 rounded-xl bg-dinkes-50/50 border border-dinkes-100">
                  <span className="text-slate-500 block">Nomor Dokumen</span>
                  <span className="font-semibold">{detail.document.documentNumber}</span>
                </div>
                <div className="p-3 rounded-xl bg-dinkes-50/50 border border-dinkes-100">
                  <span className="text-slate-500 block">Versi</span>
                  <span className="font-semibold">v{detail.document.version}</span>
                </div>
                <div className="p-3 rounded-xl bg-dinkes-50/50 border border-dinkes-100">
                  <span className="text-slate-500 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> Tanggal Berlaku
                  </span>
                  <span className="font-semibold">{detail.document.effectiveDate}</span>
                </div>
                <div className="p-3 rounded-xl bg-dinkes-50/50 border border-dinkes-100">
                  <span className="text-slate-500 flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5" /> Unit Kerja
                  </span>
                  <span className="font-semibold">{detail.document.unit}</span>
                </div>
                <div className="p-3 rounded-xl bg-dinkes-50/50 border border-dinkes-100">
                  <span className="text-slate-500 flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" /> Jumlah Chunks & Token
                  </span>
                  <span className="font-semibold">
                    {detail.document.chunkCount} chunks ({detail.document.totalTokens} token)
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-dinkes-50/50 border border-dinkes-100">
                  <span className="text-slate-500 flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5" /> Terakhir Diperbarui
                  </span>
                  <span className="font-semibold">
                    {new Date(detail.document.updatedAt).toLocaleString("id-ID")}
                  </span>
                </div>
              </div>

              {detail.document.reason && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <strong>Catatan Pemrosesan:</strong> {detail.document.reason}
                </div>
              )}
            </section>

            <section className="space-y-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-dinkes-600" />
                Potongan Pengetahuan Terindeks ({detail.chunks.length} Chunks)
              </h2>

              {detail.chunks.length === 0 ? (
                <div className="rounded-2xl bg-white border border-dinkes-100 p-6 text-sm text-slate-500">
                  Dokumen ini tidak memiliki chunk terindeks (kemungkinan berstatus non-Published atau gagal diproses).
                </div>
              ) : (
                <div className="space-y-3">
                  {detail.chunks.map((chunk) => (
                    <div
                      key={chunk.chunkId}
                      className="rounded-2xl bg-white border border-dinkes-100 p-5 shadow-sm space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-dinkes-800 bg-dinkes-50 px-2 py-0.5 rounded">
                            {chunk.chunkId}
                          </span>
                          {chunk.section && (
                            <span className="font-semibold text-slate-700">
                              Bagian: {chunk.section}
                            </span>
                          )}
                          {chunk.pageNumber && (
                            <span className="text-slate-500">Halaman {chunk.pageNumber}</span>
                          )}
                        </div>
                        <span className="text-slate-500 font-medium">
                          ~{chunk.tokenCount} token
                        </span>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-sm text-slate-700 leading-relaxed bg-slate-50/70 p-3.5 rounded-xl border border-slate-100">
                        {chunk.content}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </>
  );
}
