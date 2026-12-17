import type { SelectionPayload } from "../types/messages";
import {
  DEFAULT_MAX_SELECTION_LENGTH,
  MAX_SELECTION_LENGTH_CAP,
  MIN_SELECTION_LENGTH,
} from "../types/storage";

// Strip ASCII control chars (except \t and \n) and zero-width invisible characters.
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\uFEFF]/g;
const EXCESS_NEWLINES_RE = /\n{4,}/g;

const CODE_SIGNAL_RE =
  /(```[\s\S]*```|=>|\b(function|const|let|var|def|class|return|import|export|async|await|public|private|struct)\b\s+[A-Za-z_$]|\{\s*\n|\n\s{2,}[A-Za-z_$].*[;:])/;

const MATH_SIGNAL_RE =
  /([∑∏∫√∞≈≠≤≥±×÷∂∇∈∉⊂⊆∪∩∀∃αβγδθλμπσφω]|\\[A-Za-z]+\{?|\$\$[\s\S]+?\$\$|\$[^$\n]+\$|[A-Za-z0-9)\]]\s*[=^]\s*[A-Za-z0-9(\\-])/;

export interface SanitizedTextResult {
  text: string;
  truncated: boolean;
  originalLength: number;
}

export function clampMaxSelectionLength(limit?: number): number {
  if (typeof limit !== "number" || !Number.isFinite(limit)) {
    return DEFAULT_MAX_SELECTION_LENGTH;
  }
  return Math.min(
    MAX_SELECTION_LENGTH_CAP,
    Math.max(MIN_SELECTION_LENGTH, Math.floor(limit)),
  );
}

/**
 * Sanitize extracted webpage text while preserving code indentation and math notation.
 */
export function sanitizeExtractedText(
  rawText: string,
  maxLength: number = DEFAULT_MAX_SELECTION_LENGTH,
): SanitizedTextResult {
  const limit = clampMaxSelectionLength(maxLength);
  const normalized = rawText
    .replace(/\r\n?/g, "\n")
    .replace(CONTROL_CHARS_RE, "")
    .replace(EXCESS_NEWLINES_RE, "\n\n\n")
    .trim();

  const originalLength = normalized.length;
  if (originalLength <= limit) {
    return {
      text: normalized,
      truncated: false,
      originalLength,
    };
  }

  // Avoid splitting UTF-16 surrogate pairs at the cutoff boundary.
  const sliced = Array.from(normalized).slice(0, limit).join("").trimEnd();
  return {
    text: sliced,
    truncated: true,
    originalLength,
  };
}

export function detectCodeAndMath(text: string): {
  containsCode: boolean;
  containsMath: boolean;
} {
  return {
    containsCode: CODE_SIGNAL_RE.test(text),
    containsMath: MATH_SIGNAL_RE.test(text),
  };
}

export function sanitizeHttpUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return "";
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString().slice(0, 1000);
    }
    return "";
  } catch {
    return "";
  }
}

export function sanitizePageTitle(rawTitle: unknown): string {
  if (typeof rawTitle !== "string") return "";
  return rawTitle
    .replace(CONTROL_CHARS_RE, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

export function validateSelectionPayload(
  input: unknown,
  maxLength: number = DEFAULT_MAX_SELECTION_LENGTH,
): { valid: true; payload: SelectionPayload } | { valid: false; error: string } {
  if (!input || typeof input !== "object") {
    return { valid: false, error: "Selection payload must be an object." };
  }

  const raw = input as Record<string, unknown>;
  if (typeof raw.text !== "string") {
    return { valid: false, error: "Selection payload requires a string 'text' field." };
  }

  const sanitized = sanitizeExtractedText(raw.text, maxLength);
  if (!sanitized.text) {
    return { valid: false, error: "Selected text is empty after sanitization." };
  }

  const detected = detectCodeAndMath(sanitized.text);
  const containsCode =
    typeof raw.containsCode === "boolean"
      ? raw.containsCode || detected.containsCode
      : detected.containsCode;
  const containsMath =
    typeof raw.containsMath === "boolean"
      ? raw.containsMath || detected.containsMath
      : detected.containsMath;

  const originalLength =
    typeof raw.originalLength === "number" &&
    Number.isFinite(raw.originalLength) &&
    raw.originalLength >= sanitized.originalLength
      ? Math.floor(raw.originalLength)
      : sanitized.originalLength;

  const truncated =
    Boolean(raw.truncated) || sanitized.truncated || originalLength > sanitized.text.length;

  return {
    valid: true,
    payload: {
      text: sanitized.text,
      sourceType: "selection",
      pageTitle: sanitizePageTitle(raw.pageTitle),
      sourceUrl: sanitizeHttpUrl(raw.sourceUrl),
      containsCode,
      containsMath,
      truncated,
      originalLength,
      capturedAt:
        typeof raw.capturedAt === "string" && raw.capturedAt
          ? raw.capturedAt
          : new Date().toISOString(),
    },
  };
}
