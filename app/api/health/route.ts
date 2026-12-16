import { NextResponse } from "next/server";
import { APP_CONFIG, getDeploymentScope } from "@/lib/config";
import { loadKnowledgeIndex } from "@/lib/knowledge-engine";

export const runtime = "nodejs";

export async function GET() {
  const geminiConfigured = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "your_gemini_api_key_here"
  );

  try {
    const index = loadKnowledgeIndex();
    return NextResponse.json({
      status: "ok",
      app: APP_CONFIG.appName,
      scope: getDeploymentScope(),
      geminiConfigured,
      indexLoaded: true,
      embeddingMode: index.embeddingMode,
      generatedAt: index.generatedAt,
      publishedDocuments: index.stats.publishedDocuments,
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "degraded",
        app: APP_CONFIG.appName,
        scope: getDeploymentScope(),
        geminiConfigured,
        indexLoaded: false,
        message: err instanceof Error ? err.message : "Index pengetahuan belum tersedia.",
      },
      { status: 503 }
    );
  }
}
