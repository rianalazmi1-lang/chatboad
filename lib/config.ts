export const APP_CONFIG = {
  appName: "Sobat Dinkes",
  schemaVersion: "1.0.0",
  embeddingModel: process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001",
  embeddingDimensions: Number(process.env.GEMINI_EMBEDDING_DIMENSIONS || "768"),
  chatModel: process.env.GEMINI_CHAT_MODEL || "gemini-2.5-flash",
  chunkTargetTokens: 700,
  chunkOverlapTokens: 100,
  topKChunks: 5,
  minSimilarityThreshold: 0.25,
  maxQuestionLength: 2000,
  maxHistoryMessages: 10,
  maxHistoryMessageLength: 2000,
  rateLimitMaxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS || "20"),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || "60000"),
} as const;

export function getDeploymentScope(): "full" | "public" {
  return process.env.DEPLOYMENT_SCOPE === "public" ? "public" : "full";
}
