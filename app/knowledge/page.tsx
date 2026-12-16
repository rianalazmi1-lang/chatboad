import React from "react";
import Link from "next/link";
import { BookOpen, Layers, CheckCircle2, Lock, Activity, AlertCircle } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { KnowledgeDashboardClient } from "@/components/KnowledgeDashboardClient";
import { getServerSession } from "@/lib/access-control";
import { getKnowledgeSummaryForRole } from "@/lib/knowledge-engine";

export const dynamic = "force-dynamic";

export default async function KnowledgeDashboardPage() {
  const session = await getServerSession();

  let summary = null;
  let loadError: string | null = null;
  try {
    summary = getKnowledgeSummaryForRole(session.role);
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Gagal memuat Knowledge Base.";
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
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
              <BookOpen className="w-6 h-6 text-dinkes-600" />
              Dashboard Knowledge Base
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Inventaris dokumen resmi, metadata regulasi, versi berlaku, dan jumlah chunk yang diindeks.
            </p>
          </div>
          <Link
            href="/knowledge/status"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-dinkes-200 text-dinkes-700 hover:bg-dinkes-50 text-sm font-semibold shadow-sm transition self-start"
          >
            <Activity className="w-4 h-4" />
            Lihat Status Pemrosesan
          </Link>
        </div>

        {session.role === "GUEST" && (
          <div className="rounded-2xl bg-dinkes-50 border border-dinkes-200 p-4 flex items-start gap-3 text-xs sm:text-sm text-dinkes-900">
            <Lock className="w-4 h-4 mt-0.5 shrink-0 text-dinkes-600" />
            <p>
              Anda melihat inventaris dalam mode <strong>Publik (GUEST)</strong>. Hanya dokumen <strong>PUBLIC</strong> berstatus <strong>Published</strong> yang ditampilkan. Masuk sebagai ASN atau Admin untuk mengakses dokumen internal dan status versi arsip/draft.
            </p>
          </div>
        )}

        {loadError || !summary ? (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-6 flex items-start gap-3 text-red-800 text-sm">
            <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Knowledge Index belum tersedia</p>
              <p className="mt-1">{loadError}</p>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl bg-white border border-dinkes-100 p-4 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Dokumen Terlihat</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">
                  {summary.stats.visibleDocuments}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-dinkes-100 p-4 shadow-sm">
                <p className="text-xs font-medium text-slate-500 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Status Published
                </p>
                <p className="text-2xl font-bold text-emerald-700 mt-1">
                  {summary.stats.publishedDocuments}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-dinkes-100 p-4 shadow-sm">
                <p className="text-xs font-medium text-slate-500">PUBLIC / INTERNAL</p>
                <p className="text-2xl font-bold text-dinkes-700 mt-1">
                  {summary.stats.publicDocuments} / {summary.stats.internalDocuments}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-dinkes-100 p-4 shadow-sm">
                <p className="text-xs font-medium text-slate-500 flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-dinkes-600" />
                  Total Chunks Aktif
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-1">
                  {summary.stats.totalChunks}
                </p>
              </div>
            </div>

            <KnowledgeDashboardClient
              documents={summary.documents}
              role={session.role}
              generatedAt={summary.generatedAt}
            />
          </>
        )}
      </main>
    </>
  );
}
