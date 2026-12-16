import { AccessMode, SourceReference } from "./knowledge";

export interface ChatHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequestPayload {
  message: string;
  mode: AccessMode;
  history?: ChatHistoryMessage[];
}

export interface ChatResponsePayload {
  answer: string;
  mode: AccessMode;
  sources: SourceReference[];
  foundRelevantSources: boolean;
  model: string;
  embeddingMode: string;
  retrievedCount: number;
  timestamp: string;
}

export interface ChatErrorPayload {
  error: string;
  code:
    | "VALIDATION_ERROR"
    | "UNAUTHORIZED"
    | "FORBIDDEN"
    | "RATE_LIMITED"
    | "GEMINI_API_ERROR"
    | "INDEX_UNAVAILABLE"
    | "INTERNAL_ERROR";
  details?: string;
}
