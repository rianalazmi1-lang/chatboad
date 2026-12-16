import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/access-control";
import { getKnowledgeSummaryForRole } from "@/lib/knowledge-engine";

export const runtime = "nodejs";

export async function GET() {
  try {
    const session = await getServerSession();
    const summary = getKnowledgeSummaryForRole(session.role);
    return NextResponse.json(summary);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal memuat ringkasan Knowledge Base.",
      },
      { status: 503 }
    );
  }
}
