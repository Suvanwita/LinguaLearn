import type {
  AssessmentGenerateResponse,
  ConceptExtractResponse,
  DifficultyLevel,
  ExplainResponse,
  LearningLanguage,
  SourceType,
  TranslateResponse,
} from "./api";

export interface UserPreferences {
  language: LearningLanguage;
  difficultyLevel: DifficultyLevel;
}

export interface LearningSession {
  id: string;
  text: string;
  sourceType: SourceType;
  pageTitle: string;
  sourceUrl: string;
  language: LearningLanguage;
  difficultyLevel: DifficultyLevel;
  status: "idle" | "loading" | "ready" | "error";
  errorMessage: string | null;
  translation: TranslateResponse | null;
  explanation: ExplainResponse | null;
  concepts: ConceptExtractResponse | null;
  assessment: AssessmentGenerateResponse | null;
  updatedAt: string;
}

export interface LinguaLearnStorageState {
  preferences: UserPreferences;
  activeSession: LearningSession | null;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  language: "bn",
  difficultyLevel: "beginner",
};
