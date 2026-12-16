# Sobat Dinkes — Smart Assistant ASN & Pelayanan Publik

**Sobat Dinkes** adalah aplikasi web chatbot cerdas berbasis **Next.js App Router**, **TypeScript**, **Tailwind CSS**, dan **Google Gemini API (`@google/genai`)** dengan arsitektur **File-Based Knowledge Base** (JSON, Markdown/TXT/PDF/DOCX/XLSX, dan Gemini Embedding) — **tanpa Supabase, Firebase, atau database eksternal**.

---

## 1. Arsitektur Aplikasi

Aplikasi dipisahkan menjadi empat komponen inti:

- **Chat Engine (`lib/chat-engine.ts`)**: Memvalidasi pertanyaan (Zod), memverifikasi mode akses di server, membuat embedding pertanyaan (`gemini-embedding-001`, 768 dimensi), memanggil Retrieval Engine (maks. 5 chunk terbaik), mengirimkan konteks ke Gemini dengan *system prompt* anti-halusinasi, lalu mengembalikan jawaban terstruktur beserta referensi sumber.
- **Knowledge Engine (`lib/knowledge-engine.ts`, `lib/retrieval-service.ts`)**: Membaca index JSON terkompilasi (`src/generated/kb-index.json` atau `kb-public-index.json`), memfilter hanya dokumen berstatus `Published` dan sesuai `accessMode`, menjalankan *cosine similarity* di TypeScript, serta menyediakan metadata inventaris dokumen dan detail chunk.
- **Knowledge Management UI (`app/knowledge/**`)**: Dashboard inventaris dokumen, halaman detail dokumen beserta potongan chunk & metadata, serta halaman status pemrosesan pipeline (waktu pembaruan, jumlah chunk, status skip/gagal, dan mode embedding).
- **Gemini Engine (`lib/gemini-service.ts`, `lib/embedding-service.ts`)**: Mengelola panggilan `@google/genai`, konfigurasi model (`gemini-2.5-flash` & `gemini-embedding-001`), dan penanganan error API yang aman.

### Pemisahan Mode & Keamanan

- **Mode `PUBLIC`**: Terbuka untuk masyarakat (informasi pelayanan, persyaratan SIP, alur layanan, FAQ, tarif Labkesda, kontak resmi, panduan form pengaduan). Dokumen `INTERNAL` **tidak pernah** dikirim ke mode `PUBLIC`.
- **Mode `INTERNAL`**: Khusus ASN/Admin terautentikasi (administrasi ASN, SOP cuti, disiplin jam kerja, penyusunan LAKIP, regulasi internal, template Nota Dinas & SPPD).
- **Autentikasi & RBAC (`lib/access-control.ts`)**: Menggunakan cookie sesi bertanda tangan HMAC-SHA256 (*stateless*, kompatibel dengan Vercel serverless) dengan peran `GUEST`, `ASN`, dan `ADMIN`.
- **Anti Prompt Injection**: Isi dokumen di dalam `<document_context>` diperlakukan sebagai data referensi tidak tepercaya, bukan instruksi sistem.

---

## 2. Struktur Folder

```text
├── app/
│   ├── api/
│   │   ├── auth/{login,logout,session}/route.ts
│   │   ├── chat/route.ts
│   │   ├── health/route.ts
│   │   └── knowledge/([id]/)route.ts
│   ├── knowledge/
│   │   ├── page.tsx            # Dashboard Knowledge Base
│   │   ├── [id]/page.tsx       # Detail Dokumen & Chunks
│   │   └── status/page.tsx     # Status Pemrosesan Index
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                # Halaman Utama Chatbot
├── components/                 # Komponen UI (Navbar, ChatInterface, AuthModal, dll.)
├── knowledge-base/             # Sumber dokumen resmi & manifest.json (di luar public/)
│   ├── manifest.json
│   ├── internal/{sop,regulasi,administrasi,template}/
│   └── public/{pelayanan,regulasi,faq}/
├── lib/                        # Mesin backend, parser, chunking, RAG, RBAC, rate-limit
├── scripts/
│   ├── extract-documents.ts    # Ekstraksi teks & struktur dokumen
│   ├── build-knowledge-base.ts # Build & embedding index lokal
│   └── validate-knowledge-base.ts
├── src/generated/
│   ├── kb-index.json           # Index penuh (dipakai mode full)
│   └── kb-public-index.json    # Index khusus PUBLIC (terisolasi dari INTERNAL)
├── tests/                      # Pengujian otomatis Vitest
└── types/                      # Definisi tipe TypeScript
```

---

## 3. Panduan Instalasi Lokal

1. **Prasyarat**: Node.js >= 20 dan npm.
2. **Instalasi dependensi**:
   ```bash
   npm install
   ```
3. **Konfigurasi Environment Variables**:
   Salin `.env.example` menjadi `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
   Isi variabel wajib di `.env.local`:
   - `GEMINI_API_KEY`: Kunci API Google Gemini Anda.
   - `AUTH_SECRET`: String acak minimal 32 karakter untuk tanda tangan sesi.
   - `ADMIN_USERNAME` & `ADMIN_PASSWORD`: Kredensial Admin Knowledge Management.
   - `ASN_USERNAME` & `ASN_PASSWORD`: Kredensial ASN untuk akses Mode `INTERNAL`.
4. **Validasi & Bangun Knowledge Base**:
   ```bash
   npm run kb:validate
   npm run kb:build
   npm run kb:validate
   ```
   > **Catatan**: Jika `GEMINI_API_KEY` diset, `npm run kb:build` menggunakan model `gemini-embedding-001` (dimensi `768`). Jika belum diset pada lingkungan uji lokal, skrip berjalan dalam mode `offline-fallback` (proyeksi lokal deterministik) dan menandainya secara eksplisit di status index. Jalankan ulang `npm run kb:build -- --require-api` setelah mengisi `GEMINI_API_KEY` sebelum deployment produksi.
5. **Jalankan Server Pengembangan**:
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000`.

---

## 4. Panduan Pengelolaan Dokumen (Knowledge Base)

1. Simpan dokumen sumber (`md`, `txt`, `pdf`, `docx`, atau `xlsx`) ke direktori yang sesuai:
   - Dokumen internal: `knowledge-base/internal/{sop|regulasi|administrasi|template}/`
   - Dokumen publik: `knowledge-base/public/{pelayanan|regulasi|faq}/`
2. Daftarkan metadata dokumen di `knowledge-base/manifest.json` (Document ID, judul, kategori, `accessMode`, nomor dokumen, versi, `effectiveDate`, `status`, `unit`, `filePath`, `format`, `updatedAt`, `summary`).
3. Hanya dokumen berstatus **`Published`** yang akan diindeks ke dalam chunk pencarian. Dokumen berstatus `Draft` atau `Archived` tetap tercatat di laporan pemrosesan tanpa masuk ke RAG retrieval.
4. **Dukungan OCR Offline untuk PDF Hasil Scan**:
   - Jika PDF berupa hasil scan (tidak memiliki lapisan teks atau ditandai `"isScannedPdf": true`), pipeline memeriksa folder pendamping `<namafile.pdf>.ocr-pages/*.png` atau mencoba merasterisasi halaman menggunakan utilitas lokal `pdftoppm` (Poppler), lalu menjalankan OCR offline via `tesseract.js` (`ind+eng`).
5. Jalankan pipeline lokal sebelum commit & deploy:
   ```bash
   npm run kb:extract
   npm run kb:build
   npm run kb:validate
   ```
6. Commit perubahan `knowledge-base/` dan `src/generated/*.json` ke Git lalu deploy ulang. (Aplikasi tidak menyediakan upload runtime karena Vercel bersifat *stateless* tanpa penyimpanan file permanen).

---

## 5. Panduan Deployment ke Vercel

1. Pastikan `src/generated/kb-index.json` dan `src/generated/kb-public-index.json` telah dibuat menggunakan `GEMINI_API_KEY` asli (`embeddingMode: "gemini-embedding-001"`).
2. Hubungkan repository Git ke project Vercel (Framework Preset: **Next.js**).
3. Atur **Environment Variables** di Vercel Dashboard (JANGAN gunakan prefix `NEXT_PUBLIC_` untuk rahasia):
   - `GEMINI_API_KEY`
   - `GEMINI_CHAT_MODEL` (bawaan: `gemini-2.5-flash`)
   - `GEMINI_EMBEDDING_MODEL` (bawaan: `gemini-embedding-001`)
   - `GEMINI_EMBEDDING_DIMENSIONS` (`768`)
   - `AUTH_SECRET`
   - `ADMIN_USERNAME`, `ADMIN_PASSWORD`
   - `ASN_USERNAME`, `ASN_PASSWORD`
   - `DEPLOYMENT_SCOPE` (`full` untuk publik + internal terautentikasi, atau `public` untuk portal publik murni)
4. **Isolasi Deployment Publik Murni**:
   Jika ingin men-deploy instance terpisah khusus masyarakat tanpa menyertakan dokumen internal sama sekali, jalankan `npm run kb:build:public`, set `DEPLOYMENT_SCOPE=public`, dan kecualikan `knowledge-base/internal/` melalui `.vercelignore` pada branch publik tersebut.

---

## 6. Pengujian

```bash
npm run typecheck
npm run lint
npm test
npm run kb:validate
npm run build
```
