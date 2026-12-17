import type {
  ApiErrorEnvelope,
  ContentAnalyzeRequest,
  ContentAnalyzeResponse,
  HealthResponse,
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

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/api/v1/health");
}

export function analyzeContent(
  payload: ContentAnalyzeRequest,
): Promise<ContentAnalyzeResponse> {
  return requestJson<ContentAnalyzeResponse>("/api/v1/content/analyze", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}
