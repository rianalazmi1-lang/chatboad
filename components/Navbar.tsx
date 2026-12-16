"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  MessageSquareText,
  BookOpen,
  Activity,
  ShieldCheck,
  LogIn,
  LogOut,
  HeartPulse,
  Menu,
  X,
} from "lucide-react";
import type { UserRole } from "@/types";
import { AuthModal } from "./AuthModal";

interface NavbarProps {
  role: UserRole;
  username: string;
  authenticated: boolean;
}

export function Navbar({ role, username, authenticated }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [loginOpen, setLoginOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { href: "/", label: "Chatbot", icon: MessageSquareText },
    { href: "/knowledge", label: "Knowledge Base", icon: BookOpen },
    { href: "/knowledge/status", label: "Status Pemrosesan", icon: Activity },
  ];

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.refresh();
  }

  const roleBadgeLabel =
    role === "ADMIN" ? "Admin KB" : role === "ASN" ? "ASN Internal" : "Publik";

  const roleBadgeStyle =
    role === "ADMIN"
      ? "bg-dinkes-600 text-white"
      : role === "ASN"
        ? "bg-dinkes-100 text-dinkes-800 border border-dinkes-200"
        : "bg-slate-100 text-slate-700 border border-slate-200";

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-dinkes-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-dinkes-500 to-dinkes-700 text-white flex items-center justify-center shadow-sm">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <span className="block text-base font-bold text-slate-900 leading-tight">
                Sobat Dinkes
              </span>
              <span className="block text-[11px] font-medium text-dinkes-700">
                Smart Assistant Dinas Kesehatan
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1" aria-label="Navigasi utama">
            {navItems.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : item.href === "/knowledge"
                    ? pathname === "/knowledge" ||
                      (pathname.startsWith("/knowledge/") && pathname !== "/knowledge/status")
                    : pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium transition ${
                    active
                      ? "bg-dinkes-50 text-dinkes-700 border border-dinkes-200"
                      : "text-slate-600 hover:text-dinkes-700 hover:bg-slate-50"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${roleBadgeStyle}`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {roleBadgeLabel}
              {authenticated ? ` (${username})` : ""}
            </span>

            {authenticated ? (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setLoginOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-dinkes-600 hover:bg-dinkes-700 shadow-sm transition"
              >
                <LogIn className="w-3.5 h-3.5" />
                Masuk ASN / Admin
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-xl text-slate-600 hover:bg-dinkes-50"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-dinkes-100 bg-white px-4 py-3 space-y-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-dinkes-50"
                >
                  <Icon className="w-4 h-4 text-dinkes-600" />
                  {item.label}
                </Link>
              );
            })}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${roleBadgeStyle}`}>
                {roleBadgeLabel}
              </span>
              {authenticated ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    setLoginOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-dinkes-600 text-white"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Masuk ASN / Admin
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      <AuthModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onSuccess={() => router.refresh()}
      />
    </>
  );
}
