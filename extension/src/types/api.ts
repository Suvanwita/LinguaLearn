export type LearningLanguage = "bn" | "hi" | "en";
export type BackendTargetLanguage = "bn" | "hi" | "en" | "bilingual";
export type DifficultyLevel = "beginner" | "intermediate" | "advanced";
export type SourceType = "webpage" | "selection" | "pdf";
export type ExecutionMode = "ml" | "fallback";
export type TranslationExecutionMode = "indictrans2" | "mock" | "fallback";

export interface HealthResponse {
  status: "ok";
  service: string;
  version: string;
  environment: string;
  timestamp: string;
}

export interface ReadinessResponse {
  status: "ready" | "not_ready";
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  dependencies: {
    database: "ok" | "error";
    data_dir: "ok" | "error";
  };
  models: {
    translation: string;
    adaptation: string;
    concepts: string;
    assessment: string;
    speech: string;
  };
}

export interface TranslateRequest {
  text: string;
  source_language?: string;
  target_language: BackendTargetLanguage;
  language_mode?: string;
  subject?: string;
  preserve_terms?: boolean;
}

export interface TranslatedSegment {
  source_text: string;
  bengali_text: string | null;
  hindi_text: string | null;
}

export interface TranslateResponse {
  original_text: string;
  translated_text: string;
  source_language: string;
  target_language: BackendTargetLanguage;
  processing_time: number;
  language_mode: string;
  subject: string | null;
  mode: TranslationExecutionMode;
  model_id: string;
  model_loaded: boolean;
  device: string;
  cache_hit: boolean;
  chunks_processed: number;
  segments: TranslatedSegment[];
  combined_output: string;
  notice: string | null;
}

export interface ExplainRequest {
  text: string;
  target_language: BackendTargetLanguage;
  difficulty_level: DifficultyLevel;
}

export interface ExplainResponse {
  mode: ExecutionMode;
  target_language: BackendTargetLanguage;
  difficulty_level: DifficultyLevel;
  simplified_summary: string;
  key_takeaways: string[];
  notice: string | null;
}

export interface ConceptExtractRequest {
  text: string;
  target_language: BackendTargetLanguage;
  max_concepts?: number;
}

export interface ConceptNode {
  id: string;
  label: string;
  translated_label: string | null;
  definition: string | null;
  importance: number;
}

export interface ConceptEdge {
  source: string;
  target: string;
  relation: string;
}

export interface ConceptExtractResponse {
  mode: ExecutionMode;
  target_language: BackendTargetLanguage;
  nodes: ConceptNode[];
  edges: ConceptEdge[];
  notice: string | null;
}

export interface AssessmentGenerateRequest {
  text: string;
  target_language: BackendTargetLanguage;
  difficulty_level: DifficultyLevel;
  num_questions?: number;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correct_option_index: number;
  explanation: string;
}

export interface AssessmentGenerateResponse {
  mode: ExecutionMode;
  target_language: BackendTargetLanguage;
  difficulty_level: DifficultyLevel;
  questions: QuizQuestion[];
  notice: string | null;
}

export interface SpeechSynthesizeRequest {
  text: string;
  language: BackendTargetLanguage;
  speaking_rate?: number;
}

export interface SpeechSynthesizeResponse {
  mode: ExecutionMode;
  language: BackendTargetLanguage;
  audio_available: boolean;
  audio_base64: string | null;
  mime_type: string | null;
  fallback_text: string;
  notice: string | null;
}

export interface ContentAnalyzeRequest {
  text: string;
  target_language: BackendTargetLanguage;
  source_type: SourceType;
  source_url?: string;
  page_title?: string;
}

export interface ContentAnalyzeResponse {
  status: string;
  target_language: BackendTargetLanguage;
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

export function toBackendTargetLanguage(
  language: LearningLanguage,
): BackendTargetLanguage {
  return language === "en" ? "bilingual" : language;
}
