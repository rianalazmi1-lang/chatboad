"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Send,
  PlusCircle,
  Sparkles,
  ShieldAlert,
  Building2,
  Users,
  FileText,
  ChevronDown,
  ChevronUp,
  Loader2,
  AlertTriangle,
  Lock,
  ExternalLink,
} from "lucide-react";
import type {
  AccessMode,
  ChatHistoryMessage,
  ChatResponsePayload,
  SourceReference,
  UserRole,
} from "@/types";
import { MarkdownText } from "./MarkdownText";
import { AuthModal } from "./AuthModal";

interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceReference[];
  foundRelevantSources?: boolean;
  timestamp: string;
  mode: AccessMode;
}

interface ChatInterfaceProps {
  role: UserRole;
  deploymentScope: "full" | "public";
  geminiConfigured: boolean;
  embeddingMode: string;
}

const SUGGESTED_PROMPTS: Record<AccessMode, string[]> = {
  PUBLIC: [
    "Apa saja persyaratan dan biaya rekomendasi SIP tenaga kesehatan?",
    "Berapa tarif pemeriksaan air bersih dan mikrobiologi di Labkesda?",
    "Bagaimana alur pengaduan layanan masyarakat dan kontak resminya?",
    "Bagaimana prosedur permintaan fogging DBD dan apakah berbayar?",
  ],
  INTERNAL: [
    "Bagaimana prosedur dan batas waktu pengajuan cuti tahunan ASN?",
    "Apa ketentuan jam kerja dan toleransi keterlambatan presensi ASN?",
    "Apa struktur bab penyusunan LAKIP dan jadwal penyerahan datanya?",
    "Bagaimana format Nota Dinas internal dan batas pelaporan SPPD?",
  ],
};

export function ChatInterface({
  role,
  deploymentScope,
  geminiConfigured,
  embeddingMode,
}: ChatInterfaceProps) {
  const router = useRouter();
  const canUseInternal = deploymentScope === "full" && (role === "ASN" || role === "ADMIN");

  const [mode, setMode] = useState<AccessMode>("PUBLIC");
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});
  const [loginOpen, setLoginOpen] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);

  function handleModeSwitch(targetMode: AccessMode) {
    if (targetMode === "INTERNAL" && !canUseInternal) {
      setLoginOpen(true);
      return;
    }
    setMode(targetMode);
    setError(null);
  }

  function handleNewConversation() {
    setMessages([]);
    setError(null);
    setInput("");
    setExpandedSources({});
  }

  function toggleSources(messageId: string) {
    setExpandedSources((prev) => ({
      ...prev,
      [messageId]: !prev[messageId],
    }));
  }

  async function sendQuestion(textToSend?: string) {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed || loading) return;

    setError(null);
    const userMsg: UiMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
      timestamp: new Date().toISOString(),
      mode,
    };

    const historyPayload: ChatHistoryMessage[] = messages.slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput("");
    setLoading(true);

    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          mode,
          history: historyPayload,
        }),
      });

      const data = (await res.json()) as Partial<ChatResponsePayload> & {
        error?: string;
        code?: string;
      };

      if (!res.ok) {
        setError(data.error || "Gagal memperoleh jawaban dari Sobat Dinkes.");
        return;
      }

      const assistantId = `assistant-${Date.now()}`;
      const assistantMsg: UiMessage = {
        id: assistantId,
        role: "assistant",
        content: data.answer || "Tidak ada respons.",
        sources: data.sources ?? [],
        foundRelevantSources: data.foundRelevantSources,
        timestamp: data.timestamp || new Date().toISOString(),
        mode: data.mode ?? mode,
      };

      setMessages((prev) => [...prev, assistantMsg]);
      if ((data.sources ?? []).length > 0) {
        setExpandedSources((prev) => ({ ...prev, [assistantId]: true }));
      }
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
    } catch {
      setError("Koneksi ke server gagal. Periksa jaringan Anda lalu coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendQuestion();
    }
  }

  return (
    <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-6 flex-1 flex flex-col gap-4">
      {/* Banner status konfigurasi bila ada catatan penting */}
      {(!geminiConfigured || embeddingMode === "offline-fallback") && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-start gap-3 text-xs sm:text-sm text-amber-900">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />
          <div className="space-y-0.5">
            {!geminiConfigured && (
              <p>
                <strong>Perhatian Konfigurasi:</strong> <code className="px-1 bg-amber-100 rounded">GEMINI_API_KEY</code> belum diset di environment server. Permintaan chat akan mengembalikan pesan error konfigurasi hingga kunci API diisi.
              </p>
            )}
            {embeddingMode === "offline-fallback" && (
              <p>
                <strong>Mode Index Offline-Fallback:</strong> Knowledge index saat ini dibangun tanpa <code className="px-1 bg-amber-100 rounded">GEMINI_API_KEY</code>. Jalankan ulang <code className="px-1 bg-amber-100 rounded">npm run kb:build</code> dengan kunci Gemini sebelum produksi.
              </p>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1">
        {/* Sidebar kontrol mode & info */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl bg-white border border-dinkes-100 shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h1 className="text-base font-bold text-slate-900">Mode Asisten</h1>
              <button
                type="button"
                onClick={handleNewConversation}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-dinkes-700 bg-dinkes-50 hover:bg-dinkes-100 transition"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Percakapan Baru
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => handleModeSwitch("PUBLIC")}
                className={`text-left p-3.5 rounded-xl border transition ${
                  mode === "PUBLIC"
                    ? "bg-dinkes-50 border-dinkes-400 ring-2 ring-dinkes-200"
                    : "bg-white border-slate-200 hover:border-dinkes-200"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Users className="w-4 h-4 text-dinkes-600" />
                    Mode PUBLIC
                  </span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                    Terbuka
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  Pelayanan publik, persyaratan SIP, alur & tarif Labkesda, FAQ, kontak resmi, dan formulir pengaduan.
                </p>
              </button>

              {deploymentScope === "full" && (
                <button
                  type="button"
                  onClick={() => handleModeSwitch("INTERNAL")}
                  className={`text-left p-3.5 rounded-xl border transition ${
                    mode === "INTERNAL"
                      ? "bg-dinkes-50 border-dinkes-400 ring-2 ring-dinkes-200"
                      : "bg-white border-slate-200 hover:border-dinkes-200"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                      <Building2 className="w-4 h-4 text-dinkes-600" />
                      Mode INTERNAL (ASN)
                    </span>
                    {canUseInternal ? (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-dinkes-100 text-dinkes-800">
                        Aktif
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        <Lock className="w-3 h-3" />
                        Login
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    Administrasi ASN, SOP cuti & disiplin, panduan LAKIP, regulasi internal, serta template Nota Dinas & SPPD.
                  </p>
                </button>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Contoh Pertanyaan ({mode})
              </p>
              <div className="space-y-1.5">
                {SUGGESTED_PROMPTS[mode].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={loading}
                    onClick={() => void sendQuestion(prompt)}
                    className="w-full text-left text-xs px-3 py-2 rounded-xl bg-slate-50 hover:bg-dinkes-50 text-slate-700 hover:text-dinkes-800 border border-slate-200/80 transition disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-dinkes-600 to-dinkes-800 text-white p-5 shadow-sm space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Sparkles className="w-4 h-4" />
              Prinsip Jawaban Terverifikasi
            </div>
            <p className="text-xs text-dinkes-100 leading-relaxed">
              Setiap jawaban Sobat Dinkes bersumber hanya dari dokumen berstatus <strong>Published</strong> dan tervalidasi hak aksesnya di server. Riwayat percakapan bersifat sementara di sesi browser Anda.
            </p>
          </div>
        </aside>

        {/* Area percakapan */}
        <section className="lg:col-span-8 flex flex-col rounded-2xl bg-white border border-dinkes-100 shadow-sm overflow-hidden min-h-[560px] max-h-[calc(100vh-11rem)]">
          <div className="px-5 py-3.5 bg-dinkes-50/70 border-b border-dinkes-100 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Ruang Tanya Jawab — Mode {mode}
                </h2>
                <p className="text-xs text-slate-500">
                  {mode === "PUBLIC"
                    ? "Hanya menggunakan dokumen publik resmi Dinas Kesehatan"
                    : "Menggunakan dokumen kedinasan internal & regulasi publik resmi"}
                </p>
              </div>
            </div>
            <span className="text-[11px] font-medium text-dinkes-700 bg-white px-2.5 py-1 rounded-full border border-dinkes-200">
              Top-5 RAG Retrieval
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-gradient-to-b from-white to-dinkes-50/30">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
                <div className="w-14 h-14 rounded-2xl bg-dinkes-100 text-dinkes-600 flex items-center justify-center mb-4">
                  <Sparkles className="w-7 h-7" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  Selamat datang di Sobat Dinkes
                </h3>
                <p className="text-sm text-slate-600 max-w-md mt-1.5 leading-relaxed">
                  Ajukan pertanyaan terkait{" "}
                  {mode === "PUBLIC"
                    ? "layanan kesehatan masyarakat, persyaratan perizinan SIP, tarif Labkesda, atau pengaduan layanan."
                    : "prosedur kepegawaian ASN, SOP cuti, jam kerja, penyusunan LAKIP, maupun template tata naskah dinas."}
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3.5 ${
                      msg.role === "user"
                        ? "bg-dinkes-600 text-white shadow-sm"
                        : "bg-white border border-dinkes-100 shadow-sm text-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 mb-1.5">
                      <span
                        className={`text-[11px] font-semibold ${
                          msg.role === "user" ? "text-dinkes-100" : "text-dinkes-700"
                        }`}
                      >
                        {msg.role === "user" ? "Anda" : `Sobat Dinkes (${msg.mode})`}
                      </span>
                      <span
                        className={`text-[10px] ${
                          msg.role === "user" ? "text-dinkes-200" : "text-slate-400"
                        }`}
                      >
                        {new Date(msg.timestamp).toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>

                    {msg.role === "user" ? (
                      <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                    ) : (
                      <MarkdownText content={msg.content} />
                    )}

                    {msg.role === "assistant" && msg.sources && msg.sources.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => toggleSources(msg.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-dinkes-700 hover:text-dinkes-900"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Referensi Sumber ({msg.sources.length} dokumen)
                          {expandedSources[msg.id] ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {expandedSources[msg.id] && (
                          <div className="mt-2.5 space-y-2">
                            {msg.sources.map((src) => (
                              <div
                                key={src.chunkId}
                                className="p-3 rounded-xl bg-dinkes-50/60 border border-dinkes-100 text-xs space-y-1"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <Link
                                    href={`/knowledge/${src.documentId}`}
                                    className="font-semibold text-dinkes-800 hover:underline inline-flex items-center gap-1"
                                  >
                                    {src.title}
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </Link>
                                  <span className="shrink-0 px-2 py-0.5 rounded-full bg-white border border-dinkes-200 text-[10px] font-semibold text-dinkes-700">
                                    Skor {(src.similarity * 100).toFixed(1)}%
                                  </span>
                                </div>
                                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
                                  <span>No: {src.documentNumber}</span>
                                  <span>Versi: {src.version}</span>
                                  <span>Unit: {src.unit}</span>
                                  {src.section && <span>Bagian: {src.section}</span>}
                                  {src.pageNumber && <span>Hal: {src.pageNumber}</span>}
                                </div>
                                <p className="text-[11px] text-slate-600 italic line-clamp-2 pt-0.5">
                                  &ldquo;{src.excerpt}&rdquo;
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl px-4 py-3 bg-white border border-dinkes-100 shadow-sm inline-flex items-center gap-2.5 text-sm text-dinkes-800">
                  <Loader2 className="w-4 h-4 animate-spin text-dinkes-600" />
                  <span>Mencari dokumen resmi & menyusun jawaban...</span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {error && (
            <div className="mx-5 mb-2 p-3 rounded-xl bg-red-50 border border-red-200 flex items-start justify-between gap-3 text-xs sm:text-sm text-red-700">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-xs font-semibold underline shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion();
            }}
            className="p-4 bg-white border-t border-dinkes-100"
          >
            <div className="flex items-end gap-2.5">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  mode === "PUBLIC"
                    ? "Tanyakan informasi pelayanan publik, persyaratan, tarif, atau pengaduan..."
                    : "Tanyakan SOP ASN, disiplin jam kerja, LAKIP, atau template administrasi..."
                }
                maxLength={2000}
                className="flex-1 resize-none rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-dinkes-400 focus:border-dinkes-400"
              />
              <button
                type="submit"
                disabled={loading || input.trim().length < 2}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-dinkes-600 text-white text-sm font-semibold hover:bg-dinkes-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition shrink-0"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span className="hidden sm:inline">Kirim</span>
              </button>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
              <span>Tekan Enter untuk mengirim, Shift+Enter untuk baris baru.</span>
              <span>{input.length}/2000 karakter</span>
            </div>
          </form>
        </section>
      </div>

      <AuthModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onSuccess={() => {
          setMode("INTERNAL");
          router.refresh();
        }}
      />
    </div>
  );
}
