import React from "react";
import { Navbar } from "@/components/Navbar";
import { ChatInterface } from "@/components/ChatInterface";
import { getServerSession } from "@/lib/access-control";
import { getDeploymentScope } from "@/lib/config";
import { loadKnowledgeIndex } from "@/lib/knowledge-engine";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getServerSession();
  const scope = getDeploymentScope();
  const geminiConfigured = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "your_gemini_api_key_here"
  );

  let embeddingMode = "belum-tersedia";
  try {
    const idx = loadKnowledgeIndex();
    embeddingMode = idx.embeddingMode;
  } catch {
    embeddingMode = "belum-dibangun";
  }

  return (
    <>
      <Navbar
        role={session.role}
        username={session.username}
        authenticated={session.authenticated}
      />
      <main className="flex-1 flex flex-col">
        <ChatInterface
          role={session.role}
          deploymentScope={scope}
          geminiConfigured={geminiConfigured}
          embeddingMode={embeddingMode}
        />
      </main>
    </>
  );
}
