import type { DifficultyLevel, LearningLanguage, SourceType } from "./api";
import type {
  LearningSession,
  PreferredLanguageMode,
  UserPreferences,
} from "./storage";

export interface ExtractedPageContent {
  text: string;
  sourceType: SourceType;
  pageTitle: string;
  sourceUrl: string;
  containsCode?: boolean;
  containsMath?: boolean;
  truncated?: boolean;
  originalLength?: number;
}

export interface SelectionPayload {
  text: string;
  sourceType: "selection";
  pageTitle: string;
  sourceUrl: string;
  containsCode: boolean;
  containsMath: boolean;
  truncated: boolean;
  originalLength: number;
  capturedAt: string;
}

export interface PingMessage {
  type: "PING";
}

export interface ExtractPageContentMessage {
  type: "EXTRACT_PAGE_CONTENT";
  payload?: {
    maxLength?: number;
  };
}

export interface ExtractSelectedTextMessage {
  type: "EXTRACT_SELECTED_TEXT";
  payload?: {
    maxLength?: number;
  };
}

export interface ExtractArticleMessage {
  type: "EXTRACT_ARTICLE";
  payload?: {
    maxChunkChars?: number;
    maxTotalChars?: number;
  };
}

export interface DetectPdfDocumentMessage {
  type: "DETECT_PDF_DOCUMENT";
}

export interface UnderstandSelectionMessage {
  type: "UNDERSTAND_SELECTION";
  payload: SelectionPayload;
}

export interface SelectionExtractedMessage {
  type: "SELECTION_EXTRACTED";
  payload: SelectionPayload;
}

export interface GetPendingSelectionMessage {
  type: "GET_PENDING_SELECTION";
}

export interface ClearPendingSelectionMessage {
  type: "CLEAR_PENDING_SELECTION";
}

export interface GetPreferencesMessage {
  type: "GET_PREFERENCES";
}

export interface UpdatePreferencesMessage {
  type: "UPDATE_PREFERENCES";
  payload: Partial<UserPreferences>;
}

export interface ResetPreferencesMessage {
  type: "RESET_PREFERENCES";
}

export interface PreferencesUpdatedMessage {
  type: "PREFERENCES_UPDATED";
  payload: UserPreferences;
}

export interface StartLearningSessionMessage {
  type: "START_LEARNING_SESSION";
  payload: {
    tabId?: number;
    text?: string;
    sourceType?: SourceType;
    pageTitle?: string;
    sourceUrl?: string;
    containsCode?: boolean;
    containsMath?: boolean;
    language: LearningLanguage;
    languageMode?: PreferredLanguageMode;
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
  | ExtractSelectedTextMessage
  | ExtractArticleMessage
  | DetectPdfDocumentMessage
  | UnderstandSelectionMessage
  | SelectionExtractedMessage
  | GetPendingSelectionMessage
  | ClearPendingSelectionMessage
  | GetPreferencesMessage
  | UpdatePreferencesMessage
  | ResetPreferencesMessage
  | PreferencesUpdatedMessage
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
