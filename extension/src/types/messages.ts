import type { DifficultyLevel, LearningLanguage, SourceType } from "./api";
import type { LearningSession, UserPreferences } from "./storage";

export interface ExtractedPageContent {
  text: string;
  sourceType: SourceType;
  pageTitle: string;
  sourceUrl: string;
}

export interface PingMessage {
  type: "PING";
}

export interface ExtractPageContentMessage {
  type: "EXTRACT_PAGE_CONTENT";
}

export interface GetPreferencesMessage {
  type: "GET_PREFERENCES";
}

export interface UpdatePreferencesMessage {
  type: "UPDATE_PREFERENCES";
  payload: Partial<UserPreferences>;
}

export interface StartLearningSessionMessage {
  type: "START_LEARNING_SESSION";
  payload: {
    tabId?: number;
    text?: string;
    sourceType?: SourceType;
    pageTitle?: string;
    sourceUrl?: string;
    language: LearningLanguage;
    difficultyLevel: DifficultyLevel;
  };
}

export interface GetActiveSessionMessage {
  type: "GET_ACTIVE_SESSION";
}

export interface OpenSidePanelMessage {
  type: "OPEN_SIDE_PANEL";
  payload?: {
    windowId?: number;
  };
}

export interface SessionUpdatedMessage {
  type: "SESSION_UPDATED";
  payload: LearningSession;
}

export type ExtensionMessage =
  | PingMessage
  | ExtractPageContentMessage
  | GetPreferencesMessage
  | UpdatePreferencesMessage
  | StartLearningSessionMessage
  | GetActiveSessionMessage
  | OpenSidePanelMessage
  | SessionUpdatedMessage;

export interface MessageResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface PingPayload {
  service: string;
  timestamp: string;
}
