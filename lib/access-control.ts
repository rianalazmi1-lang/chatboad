import crypto from "crypto";
import { cookies } from "next/headers";
import type { AccessMode, AuthSession, DocumentProcessingResult, UserRole } from "@/types";
import { getDeploymentScope } from "./config";

export const SESSION_COOKIE_NAME = "sobat_dinkes_session";
const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 jam

function getAuthSecret(): string | null {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 16 && !secret.startsWith("replace_with_")) {
    return secret;
  }
  return null;
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf-8");
  const bufB = Buffer.from(b, "utf-8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function signPayload(payloadB64: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

export function createSessionToken(username: string, role: Exclude<UserRole, "GUEST">): string {
  const secret = getAuthSecret();
  if (!secret) {
    throw new Error("AUTH_SECRET belum dikonfigurasi dengan aman di server.");
  }
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = JSON.stringify({ u: username, r: role, exp });
  const payloadB64 = Buffer.from(payload, "utf-8").toString("base64url");
  const sig = signPayload(payloadB64, secret);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): AuthSession {
  const guestSession: AuthSession = {
    authenticated: false,
    username: "tamu-publik",
    role: "GUEST",
  };

  if (!token || !token.includes(".")) {
    return guestSession;
  }

  const secret = getAuthSecret();
  if (!secret) {
    return guestSession;
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return guestSession;
  }

  const [payloadB64, sig] = parts;
  const expectedSig = signPayload(payloadB64, secret);
  if (!safeEqual(sig, expectedSig)) {
    return guestSession;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf-8")) as {
      u?: string;
      r?: UserRole;
      exp?: number;
    };
    const now = Math.floor(Date.now() / 1000);
    if (!parsed.u || !parsed.r || !parsed.exp || parsed.exp < now) {
      return guestSession;
    }
    if (parsed.r !== "ASN" && parsed.r !== "ADMIN") {
      return guestSession;
    }
    return {
      authenticated: true,
      username: parsed.u,
      role: parsed.r,
      expiresAt: parsed.exp * 1000,
    };
  } catch {
    return guestSession;
  }
}

export async function getServerSession(): Promise<AuthSession> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    return verifySessionToken(token);
  } catch {
    return {
      authenticated: false,
      username: "tamu-publik",
      role: "GUEST",
    };
  }
}

export function authenticateCredentials(
  username: string,
  password: string
): { ok: true; username: string; role: "ADMIN" | "ASN" } | { ok: false; reason: string; status: number } {
  const secret = getAuthSecret();
  if (!secret) {
    return {
      ok: false,
      reason: "Autentikasi belum dikonfigurasi (AUTH_SECRET minimal 16 karakter wajib diset di server).",
      status: 503,
    };
  }

  const adminUser = process.env.ADMIN_USERNAME;
  const adminPass = process.env.ADMIN_PASSWORD;
  const asnUser = process.env.ASN_USERNAME;
  const asnPass = process.env.ASN_PASSWORD;

  if (
    adminUser &&
    adminPass &&
    adminPass !== "change_me_strong_admin_password" &&
    safeEqual(username, adminUser) &&
    safeEqual(password, adminPass)
  ) {
    return { ok: true, username: adminUser, role: "ADMIN" };
  }

  if (
    asnUser &&
    asnPass &&
    asnPass !== "change_me_strong_asn_password" &&
    safeEqual(username, asnUser) &&
    safeEqual(password, asnPass)
  ) {
    return { ok: true, username: asnUser, role: "ASN" };
  }

  if (!adminPass && !asnPass) {
    return {
      ok: false,
      reason: "Kredensial ASN/Admin belum dikonfigurasi pada environment variables server.",
      status: 503,
    };
  }

  return {
    ok: false,
    reason: "Username atau kata sandi tidak valid.",
    status: 401,
  };
}

/**
 * Menentukan apakah peran pengguna berhak mengakses mode chatbot tertentu.
 * - GUEST hanya diizinkan mengakses mode PUBLIC.
 * - ASN dan ADMIN diizinkan mengakses PUBLIC dan INTERNAL (kecuali jika DEPLOYMENT_SCOPE=public).
 */
export function canAccessChatMode(role: UserRole, mode: AccessMode): boolean {
  if (mode === "PUBLIC") {
    return true;
  }
  if (getDeploymentScope() === "public") {
    return false;
  }
  return role === "ASN" || role === "ADMIN";
}

/**
 * Filter akses dokumen pada tingkat server untuk endpoint Knowledge Management / Detail.
 */
export function canViewKnowledgeDocument(role: UserRole, doc: DocumentProcessingResult): boolean {
  if (getDeploymentScope() === "public" && doc.accessMode === "INTERNAL") {
    return false;
  }
  if (role === "ADMIN") {
    return true;
  }
  if (role === "ASN") {
    return doc.status === "Published";
  }
  // GUEST hanya boleh melihat dokumen PUBLIC yang Published
  return doc.accessMode === "PUBLIC" && doc.status === "Published";
}

export function canViewProcessingDetails(role: UserRole): boolean {
  return role === "ADMIN" || role === "ASN";
}
