import type { DifficultyLevel, LearningLanguage, SourceType } from "./api";

export type WorkspaceTabId =
  | "translate"
  | "explain"
  | "vocabulary"
  | "concepts"
  | "quiz";

export type ThemeMode = "light" | "dark";

export interface TranslationSegmentItem {
  id: string;
  sourceText: string;
  translatedText: string;
  secondaryText?: string;
}

export interface VocabularyTermItem {
  id: string;
  term: string;
  translatedTerm: string;
  partOfSpeech: string;
  definition: string;
  exampleSentence: string;
}

export interface ConceptRelationItem {
  label: string;
  relation: "prerequisite" | "leads_to" | "part_of";
}

export interface ConceptExplanationItem {
  id: string;
  title: string;
  translatedTitle: string;
  summary: string;
  importanceScore: number;
  relations: ConceptRelationItem[];
}

export interface QuizQuestionItem {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface MockLessonBundle {
  title: string;
  sourceType: SourceType;
  sourceUrl: string;
  originalText: string;
  language: LearningLanguage;
  difficultyLevel: DifficultyLevel;
  translationSegments: TranslationSegmentItem[];
  simplifiedSummary: string;
  keyTakeaways: string[];
  analogyNote: string;
  vocabulary: VocabularyTermItem[];
  concepts: ConceptExplanationItem[];
  quiz: QuizQuestionItem[];
}
