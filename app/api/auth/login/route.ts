import { NextResponse } from "next/server";
import { z } from "zod";
import {
  authenticateCredentials,
  createSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/access-control";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";

export const runtime = "nodejs";

const loginSchema = z.object({
  username: z.string().trim().min(2, "Username wajib diisi.").max(80),
  password: z.string().min(4, "Kata sandi wajib diisi.").max(200),
});

export async function POST(request: Request) {
  const clientId = `login:${getClientIdentifier(request.headers)}`;
  const rate = checkRateLimit(clientId, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan login. Silakan tunggu 1 menit." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Input login tidak valid." },
      { status: 400 }
    );
  }

  const authResult = authenticateCredentials(parsed.data.username, parsed.data.password);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.reason }, { status: authResult.status });
  }

  const token = createSessionToken(authResult.username, authResult.role);
  const response = NextResponse.json({
    authenticated: true,
    username: authResult.username,
    role: authResult.role,
  });

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });

  return response;
}
