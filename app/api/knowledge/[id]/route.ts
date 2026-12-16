import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/access-control";
import { getAuthorizedDocumentDetail } from "@/lib/knowledge-engine";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = await getServerSession();
    const detail = getAuthorizedDocumentDetail(id, session.role);

    if (!detail) {
      return NextResponse.json(
        {
          error:
            "Dokumen tidak ditemukan atau Anda tidak memiliki hak akses untuk melihat dokumen ini.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json(detail);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Gagal memuat detail dokumen.",
      },
      { status: 503 }
    );
  }
}
