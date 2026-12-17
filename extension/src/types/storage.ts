import type {
  AssessmentGenerateResponse,
  ConceptExtractResponse,
  DifficultyLevel,
  ExplainResponse,
  LearningLanguage,
  SourceType,
  TranslateResponse,
} from "./api";
import type { ThemeMode } from "./learning";

export type PreferredLanguageMode =
  | "pure_bengali"
  | "bengali_english"
  | "pure_hindi"
  | "hindi_english"
  | "english";

export type SubjectId =
  | "biology"
  | "physics"
  | "chemistry"
  | "mathematics"
  | "computer_science"
  | "economics"
  | "history"
  | "literature";

export interface UserPreferences {
  language: LearningLanguage;
  languageMode: PreferredLanguageMode;
  difficultyLevel: DifficultyLevel;
  preferredSubjects: SubjectId[];
  learningHistoryEnabled: boolean;
  maxSelectionLength: number;
  theme: ThemeMode;
  updatedAt: string;
}

export interface LearningHistoryEntry {
  id: string;
  title: string;
  sourceType: SourceType;
  languageMode: PreferredLanguageMode;
  difficultyLevel: DifficultyLevel;
  wordCount: number;
  recordedAt: string;
}

/**
 * Stored session metadata only — raw webpage text is intentionally NOT persisted
 * to chrome.storage.local by default for learner privacy.
 */
export interface StoredSessionMetadata {
  id: string;
  sourceType: SourceType;
  pageTitle: string;
  wordCount: number;
  language: LearningLanguage;
  languageMode: PreferredLanguageMode;
  difficultyLevel: DifficultyLevel;
  status: "idle" | "loading" | "ready" | "error";
  errorMessage: string | null;
  updatedAt: string;
}

export interface LearningSession extends StoredSessionMetadata {
  text: string;
  sourceUrl: string;
  translation: TranslateResponse | null;
  explanation: ExplainResponse | null;
  concepts: ConceptExtractResponse | null;
  assessment: AssessmentGenerateResponse | null;
}

export interface LinguaLearnStorageState {
  preferences: UserPreferences;
  activeSession: StoredSessionMetadata | null;
  learningHistory: LearningHistoryEntry[];
}

export interface ExportedPreferencesBundle {
  schemaVersion: 1;
  app: "LinguaLearn";
  exportedAt: string;
  preferences: UserPreferences;
}

export const SUBJECT_OPTIONS: { id: SubjectId; label: string }[] = [
  { id: "biology", label: "Biology" },
  { id: "physics", label: "Physics" },
  { id: "chemistry", label: "Chemistry" },
  { id: "mathematics", label: "Mathematics" },
  { id: "computer_science", label: "Computer Science" },
  { id: "economics", label: "Economics" },
  { id: "history", label: "History" },
  { id: "literature", label: "Literature" },
];

export const LANGUAGE_MODE_OPTIONS: {
  id: PreferredLanguageMode;
  label: string;
  shortLabel: string;
  language: LearningLanguage;
  description: string;
}[] = [
  {
    id: "pure_bengali",
    label: "Pure Bengali",
    shortLabel: "Pure BN · বাংলা",
    language: "bn",
    description: "Explanations and translations entirely in Bengali.",
  },
  {
    id: "bengali_english",
    label: "Bengali-English",
    shortLabel: "BN + EN",
    language: "bn",
    description: "Bengali explanations with English technical terms kept inline.",
  },
  {
    id: "pure_hindi",
    label: "Pure Hindi",
    shortLabel: "Pure HI · हिन्दी",
    language: "hi",
    description: "Explanations and translations entirely in Hindi.",
  },
  {
    id: "hindi_english",
    label: "Hindi-English",
    shortLabel: "HI + EN",
    language: "hi",
    description: "Hindi explanations with English technical terms kept inline.",
  },
  {
    id: "english",
    label: "English",
    shortLabel: "English",
    language: "en",
    description: "Simplified English with optional bilingual term glosses.",
  },
];

export const MIN_SELECTION_LENGTH = 500;
export const MAX_SELECTION_LENGTH_CAP = 15000;
export const DEFAULT_MAX_SELECTION_LENGTH = 4000;

export const DEFAULT_PREFERENCES: UserPreferences = {
  language: "bn",
  languageMode: "bengali_english",
  difficultyLevel: "beginner",
  preferredSubjects: ["biology", "computer_science"],
  learningHistoryEnabled: false,
  maxSelectionLength: DEFAULT_MAX_SELECTION_LENGTH,
  theme: "light",
  updatedAt: "1970-01-01T00:00:00.000Z",
};
