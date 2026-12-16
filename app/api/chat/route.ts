import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/access-control";
import { ChatEngineError, executeChatPipeline } from "@/lib/chat-engine";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const clientId = `chat:${getClientIdentifier(request.headers)}`;
  const rate = checkRateLimit(clientId);

  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "Batas permintaan terlampaui. Mohon tunggu sebelum mengirim pertanyaan kembali.",
        code: "RATE_LIMITED",
      },
      {
        status: 429,
        headers: {
          "X-RateLimit-Limit": String(rate.limit),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": String(rate.resetAt),
        },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format JSON permintaan tidak valid.", code: "VALIDATION_ERROR" },
      { status: 400 }
    );
  }

  try {
    const session = await getServerSession();
    const result = await executeChatPipeline(body, session.role);

    return NextResponse.json(result, {
      headers: {
        "X-RateLimit-Limit": String(rate.limit),
        "X-RateLimit-Remaining": String(rate.remaining),
      },
    });
  } catch (err) {
    if (err instanceof ChatEngineError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }

    return NextResponse.json(
      {
        error: "Terjadi kesalahan internal pada server saat memproses pertanyaan.",
        code: "INTERNAL_ERROR",
      },
      { status: 500 }
    );
  }
}
