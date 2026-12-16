import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sobat Dinkes — Asisten Cerdas ASN & Pelayanan Publik",
  description:
    "Chatbot Smart Assistant Dinas Kesehatan berbasis dokumen resmi, Next.js, dan Gemini AI.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="font-sans antialiased min-h-screen flex flex-col bg-[#f4f9ff] text-slate-900">
        {children}
      </body>
    </html>
  );
}
