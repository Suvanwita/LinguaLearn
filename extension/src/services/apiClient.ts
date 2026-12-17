import {
  toBackendTargetLanguage,
  type ApiErrorEnvelope,
  type AssessmentGenerateRequest,
  type AssessmentGenerateResponse,
  type ConceptExtractRequest,
  type ConceptExtractResponse,
  type ContentAnalyzeRequest,
  type ContentAnalyzeResponse,
  type DifficultyLevel,
  type ExplainRequest,
  type ExplainResponse,
  type HealthResponse,
  type LearningLanguage,
  type ReadinessResponse,
  type SpeechSynthesizeRequest,
  type SpeechSynthesizeResponse,
  type TranslateRequest,
  type TranslateResponse,
} from "../types/api";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as ApiErrorEnvelope;
      if (body.error?.message) {
        errorMessage = body.error.message;
      }
    } catch {
      // Fallback to status message when response body is not JSON.
    }
    throw new Error(errorMessage);
  }

  return (await response.json()) as T;
}

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/api/v1/health");
}

export function fetchReadiness(): Promise<ReadinessResponse> {
  return requestJson<ReadinessResponse>("/api/v1/ready");
}

export function analyzeContent(
  payload: ContentAnalyzeRequest,
): Promise<ContentAnalyzeResponse> {
  return requestJson<ContentAnalyzeResponse>("/api/v1/content/analyze", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function translateText(
  payload: TranslateRequest,
): Promise<TranslateResponse> {
  return requestJson<TranslateResponse>("/api/v1/translate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function explainText(payload: ExplainRequest): Promise<ExplainResponse> {
  return requestJson<ExplainResponse>("/api/v1/explain", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function extractConcepts(
  payload: ConceptExtractRequest,
): Promise<ConceptExtractResponse> {
  return requestJson<ConceptExtractResponse>("/api/v1/concepts/extract", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function generateAssessment(
  payload: AssessmentGenerateRequest,
): Promise<AssessmentGenerateResponse> {
  return requestJson<AssessmentGenerateResponse>("/api/v1/assessment/generate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function synthesizeSpeech(
  payload: SpeechSynthesizeRequest,
): Promise<SpeechSynthesizeResponse> {
  return requestJson<SpeechSynthesizeResponse>("/api/v1/speech/synthesize", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function runLearningPipeline(params: {
  text: string;
  language: LearningLanguage;
  difficultyLevel: DifficultyLevel;
}): Promise<{
  translation: TranslateResponse;
  explanation: ExplainResponse;
  concepts: ConceptExtractResponse;
  assessment: AssessmentGenerateResponse;
}> {
  const targetLanguage = toBackendTargetLanguage(params.language);

  const [translation, explanation, concepts, assessment] = await Promise.all([
    translateText({
      text: params.text,
      target_language: targetLanguage,
      preserve_terms: true,
    }),
    explainText({
      text: params.text,
      target_language: targetLanguage,
      difficulty_level: params.difficultyLevel,
    }),
    extractConcepts({
      text: params.text,
      target_language: targetLanguage,
      max_concepts: 8,
    }),
    generateAssessment({
      text: params.text,
      target_language: targetLanguage,
      difficulty_level: params.difficultyLevel,
      num_questions: 3,
    }),
  ]);

  return { translation, explanation, concepts, assessment };
}
