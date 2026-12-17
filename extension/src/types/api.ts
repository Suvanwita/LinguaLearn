export type TargetLanguage = "bn" | "hi" | "bilingual";

export type SourceType = "webpage" | "selection" | "pdf";

export interface HealthResponse {
  status: "ok" | "degraded";
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  dependencies: {
    database: "ok" | "error";
  };
}

export interface ContentAnalyzeRequest {
  text: string;
  target_language: TargetLanguage;
  source_type: SourceType;
  source_url?: string;
  page_title?: string;
}

export interface ContentAnalyzeResponse {
  status: string;
  target_language: TargetLanguage;
  source_type: SourceType;
  character_count: number;
  word_count: number;
  preview_text: string;
  message: string;
  pipeline_modules: Record<string, string>;
}

export interface ApiErrorEnvelope {
  error?: {
    code: string;
    message: string;
    request_id?: string | null;
  };
}

export interface ExtractedPageContent {
  text: string;
  sourceType: SourceType;
  pageTitle: string;
  sourceUrl: string;
}
