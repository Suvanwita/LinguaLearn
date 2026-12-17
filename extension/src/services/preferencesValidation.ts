import type { DifficultyLevel, LearningLanguage } from "../types/api";
import type { ThemeMode } from "../types/learning";
import {
  DEFAULT_PREFERENCES,
  LANGUAGE_MODE_OPTIONS,
  MAX_SELECTION_LENGTH_CAP,
  MIN_SELECTION_LENGTH,
  SUBJECT_OPTIONS,
  type PreferredLanguageMode,
  type SubjectId,
  type UserPreferences,
} from "../types/storage";

const VALID_LANGUAGES = new Set<LearningLanguage>(["bn", "hi", "en"]);
const VALID_MODES = new Set<PreferredLanguageMode>(
  LANGUAGE_MODE_OPTIONS.map((m) => m.id),
);
const VALID_LEVELS = new Set<DifficultyLevel>([
  "beginner",
  "intermediate",
  "advanced",
]);
const VALID_SUBJECTS = new Set<SubjectId>(SUBJECT_OPTIONS.map((s) => s.id));
const VALID_THEMES = new Set<ThemeMode>(["light", "dark"]);

export interface PreferenceValidationResult {
  valid: boolean;
  errors: string[];
  sanitized: UserPreferences;
}

export function deriveLanguageFromMode(
  mode: PreferredLanguageMode,
): LearningLanguage {
  const found = LANGUAGE_MODE_OPTIONS.find((item) => item.id === mode);
  return found?.language ?? "bn";
}

export function deriveDefaultModeForLanguage(
  language: LearningLanguage,
  currentMode?: PreferredLanguageMode,
): PreferredLanguageMode {
  if (language === "bn") {
    return currentMode === "pure_bengali" ? "pure_bengali" : "bengali_english";
  }
  if (language === "hi") {
    return currentMode === "pure_hindi" ? "pure_hindi" : "hindi_english";
  }
  return "english";
}

export function validatePreferences(
  input: unknown,
  fallback: UserPreferences = DEFAULT_PREFERENCES,
): PreferenceValidationResult {
  const errors: string[] = [];
  if (!input || typeof input !== "object") {
    return {
      valid: false,
      errors: ["Preferences payload must be an object."],
      sanitized: { ...fallback, updatedAt: new Date().toISOString() },
    };
  }

  const raw = input as Record<string, unknown>;

  let languageMode = fallback.languageMode;
  if (raw.languageMode !== undefined) {
    if (
      typeof raw.languageMode === "string" &&
      VALID_MODES.has(raw.languageMode as PreferredLanguageMode)
    ) {
      languageMode = raw.languageMode as PreferredLanguageMode;
    } else {
      errors.push(`Invalid languageMode: ${String(raw.languageMode)}`);
    }
  }

  let language = fallback.language;
  if (raw.language !== undefined) {
    if (
      typeof raw.language === "string" &&
      VALID_LANGUAGES.has(raw.language as LearningLanguage)
    ) {
      language = raw.language as LearningLanguage;
      if (raw.languageMode === undefined) {
        languageMode = deriveDefaultModeForLanguage(language, languageMode);
      }
    } else {
      errors.push(`Invalid language: ${String(raw.language)}`);
    }
  } else if (raw.languageMode !== undefined) {
    language = deriveLanguageFromMode(languageMode);
  }

  // Ensure language and languageMode stay consistent when both are passed.
  const expectedLangForMode = deriveLanguageFromMode(languageMode);
  if (language !== expectedLangForMode) {
    if (raw.languageMode !== undefined && raw.language === undefined) {
      language = expectedLangForMode;
    } else if (raw.language !== undefined && raw.languageMode === undefined) {
      languageMode = deriveDefaultModeForLanguage(language, languageMode);
    } else {
      errors.push(
        `Language '${language}' does not match languageMode '${languageMode}'.`,
      );
      language = expectedLangForMode;
    }
  }

  let difficultyLevel = fallback.difficultyLevel;
  if (raw.difficultyLevel !== undefined) {
    if (
      typeof raw.difficultyLevel === "string" &&
      VALID_LEVELS.has(raw.difficultyLevel as DifficultyLevel)
    ) {
      difficultyLevel = raw.difficultyLevel as DifficultyLevel;
    } else {
      errors.push(`Invalid difficultyLevel: ${String(raw.difficultyLevel)}`);
    }
  }

  let preferredSubjects = [...fallback.preferredSubjects];
  if (raw.preferredSubjects !== undefined) {
    if (Array.isArray(raw.preferredSubjects)) {
      const cleaned: SubjectId[] = [];
      for (const item of raw.preferredSubjects) {
        if (typeof item === "string" && VALID_SUBJECTS.has(item as SubjectId)) {
          if (!cleaned.includes(item as SubjectId)) {
            cleaned.push(item as SubjectId);
          }
        } else {
          errors.push(`Invalid subject: ${String(item)}`);
        }
      }
      preferredSubjects = cleaned;
    } else {
      errors.push("preferredSubjects must be an array.");
    }
  }

  let learningHistoryEnabled = fallback.learningHistoryEnabled;
  if (raw.learningHistoryEnabled !== undefined) {
    if (typeof raw.learningHistoryEnabled === "boolean") {
      learningHistoryEnabled = raw.learningHistoryEnabled;
    } else {
      errors.push("learningHistoryEnabled must be a boolean.");
    }
  }

  let maxSelectionLength = fallback.maxSelectionLength;
  if (raw.maxSelectionLength !== undefined) {
    if (
      typeof raw.maxSelectionLength === "number" &&
      Number.isInteger(raw.maxSelectionLength) &&
      raw.maxSelectionLength >= MIN_SELECTION_LENGTH &&
      raw.maxSelectionLength <= MAX_SELECTION_LENGTH_CAP
    ) {
      maxSelectionLength = raw.maxSelectionLength;
    } else {
      errors.push(
        `maxSelectionLength must be an integer between ${MIN_SELECTION_LENGTH} and ${MAX_SELECTION_LENGTH_CAP}.`,
      );
    }
  }

  let theme = fallback.theme;
  if (raw.theme !== undefined) {
    if (
      typeof raw.theme === "string" &&
      VALID_THEMES.has(raw.theme as ThemeMode)
    ) {
      theme = raw.theme as ThemeMode;
    } else {
      errors.push(`Invalid theme: ${String(raw.theme)}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized: {
      language,
      languageMode,
      difficultyLevel,
      preferredSubjects,
      learningHistoryEnabled,
      maxSelectionLength,
      theme,
      updatedAt: new Date().toISOString(),
    },
  };
}
