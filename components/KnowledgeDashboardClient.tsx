"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Search, FileText, Filter, ExternalLink, Layers, CheckCircle2, Clock, Archive } from "lucide-react";
import type { DocumentProcessingResult, UserRole } from "@/types";

interface KnowledgeDashboardClientProps {
  documents: DocumentProcessingResult[];
  role: UserRole;
  generatedAt: string;
}

export function KnowledgeDashboardClient({
  documents,
  role,
  generatedAt,
}: KnowledgeDashboardClientProps) {
  const [query, setQuery] = useState("");
  const [accessFilter, setAccessFilter] = useState<"ALL" | "PUBLIC" | "INTERNAL">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "Published" | "Draft" | "Archived">("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  const categories = useMemo(() => {
    const set = new Set(documents.map((d) => d.category));
    return ["ALL", ...Array.from(set)];
  }, [documents]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((doc) => {
      if (accessFilter !== "ALL" && doc.accessMode !== accessFilter) return false;
      if (statusFilter !== "ALL" && doc.status !== statusFilter) return false;
      if (categoryFilter !== "ALL" && doc.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.documentId.toLowerCase().includes(q) ||
        doc.documentNumber.toLowerCase().includes(q) ||
        doc.unit.toLowerCase().includes(q)
      );
    });
  }, [documents, query, accessFilter, statusFilter, categoryFilter]);

  return (
    <div className="space-y-5">
      {/* Filter & pencarian */}
      <div className="rounded-2xl bg-white border border-dinkes-100 p-4 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari judul dokumen, ID, nomor surat, atau unit kerja..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-dinkes-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 mr-1">
            <Filter className="w-3.5 h-3.5" />
            Filter:
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter kategori"
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white text-slate-700"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === "ALL" ? "Semua Kategori" : cat.toUpperCase()}
              </option>
            ))}
          </select>

          {role !== "GUEST" && (
            <select
              value={accessFilter}
              onChange={(e) => setAccessFilter(e.target.value as "ALL" | "PUBLIC" | "INTERNAL")}
              aria-label="Filter mode akses"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white text-slate-700"
            >
              <option value="ALL">Semua Akses</option>
              <option value="PUBLIC">PUBLIC</option>
              <option value="INTERNAL">INTERNAL</option>
            </select>
          )}

          {role === "ADMIN" && (
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | "Published" | "Draft" | "Archived")
              }
              aria-label="Filter status dokumen"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white text-slate-700"
            >
              <option value="ALL">Semua Status</option>
              <option value="Published">Published</option>
              <option value="Draft">Draft</option>
              <option value="Archived">Archived</option>
            </select>
          )}
        </div>
      </div>

      {/* Daftar dokumen */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dinkes-100 p-10 text-center text-sm text-slate-500">
          Tidak ada dokumen yang cocok dengan kriteria pencarian Anda.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {filtered.map((doc) => {
            const statusIcon =
              doc.status === "Published" ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              ) : doc.status === "Draft" ? (
                <Clock className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <Archive className="w-3.5 h-3.5 text-slate-500" />
              );

            const statusBadge =
              doc.status === "Published"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : doc.status === "Draft"
                  ? "bg-amber-50 text-amber-700 border-amber-200"
                  : "bg-slate-100 text-slate-600 border-slate-200";

            return (
              <div
                key={doc.documentId}
                className="rounded-2xl bg-white border border-dinkes-100 p-5 shadow-sm hover:border-dinkes-300 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-dinkes-50 text-dinkes-800 border border-dinkes-200">
                      {doc.documentId}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                        doc.accessMode === "INTERNAL"
                          ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                          : "bg-sky-50 text-sky-700 border border-sky-200"
                      }`}
                    >
                      {doc.accessMode}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${statusBadge}`}
                    >
                      {statusIcon}
                      {doc.status}
                    </span>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 uppercase">
                      {doc.category} • {doc.format}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 leading-snug">
                    <Link href={`/knowledge/${doc.documentId}`} className="hover:text-dinkes-700">
                      {doc.title}
                    </Link>
                  </h3>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span>
                      <strong>Nomor:</strong> {doc.documentNumber}
                    </span>
                    <span>
                      <strong>Versi:</strong> v{doc.version}
                    </span>
                    <span>
                      <strong>Berlaku:</strong> {doc.effectiveDate}
                    </span>
                    <span>
                      <strong>Unit:</strong> {doc.unit}
                    </span>
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100">
                  <div className="flex items-center gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 font-semibold text-dinkes-700 bg-dinkes-50 px-2.5 py-1 rounded-lg">
                      <Layers className="w-3.5 h-3.5" />
                      {doc.chunkCount} chunks
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <FileText className="w-3.5 h-3.5" />
                      {doc.totalTokens} tok
                    </span>
                  </div>
                  <Link
                    href={`/knowledge/${doc.documentId}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-dinkes-600 text-white hover:bg-dinkes-700 transition"
                  >
                    Detail Dokumen
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="text-xs text-slate-500 text-right">
        Index terakhir diperbarui: {new Date(generatedAt).toLocaleString("id-ID")}
      </p>
    </div>
  );
}
