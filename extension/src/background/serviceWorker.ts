import { runLearningPipeline } from "../services/apiClient";
import {
  getActiveSessionMetadata,
  getPreferences,
  initializePreferences,
  recordLearningHistoryEntry,
  resetPreferences,
  saveActiveSessionMetadata,
  savePreferences,
} from "../services/storage";
import type {
  ExtensionMessage,
  ExtractedPageContent,
  MessageResult,
  PingPayload,
  StartLearningSessionMessage,
} from "../types/messages";
import type {
  LearningSession,
  StoredSessionMetadata,
  UserPreferences,
} from "../types/storage";

const DEFAULT_SAMPLE_TEXT =
  "Photosynthesis is the process by which green plants convert light energy into chemical energy using chlorophyll.";

chrome.runtime.onInstalled.addListener(() => {
  void initializePreferences();
  if (chrome.sidePanel?.setPanelBehavior) {
    void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  }
});

chrome.runtime.onStartup.addListener(() => {
  void initializePreferences();
});

chrome.runtime.onMessage.addListener(
  (
    message: ExtensionMessage,
    _sender,
    sendResponse: (response: MessageResult<unknown>) => void,
  ) => {
    void handleRuntimeMessage(message)
      .then(sendResponse)
      .catch((err: unknown) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : "Unhandled background error.",
        });
      });

    return true;
  },
);

async function handleRuntimeMessage(
  message: ExtensionMessage,
): Promise<MessageResult<unknown>> {
  switch (message.type) {
    case "PING": {
      const payload: PingPayload = {
        service: "lingualearn-background",
        timestamp: new Date().toISOString(),
      };
      return { ok: true, data: payload };
    }

    case "GET_PREFERENCES": {
      const prefs: UserPreferences = await getPreferences();
      return { ok: true, data: prefs };
    }

    case "UPDATE_PREFERENCES": {
      const updated = await savePreferences(message.payload);
      broadcastMessage({ type: "PREFERENCES_UPDATED", payload: updated });
      return { ok: true, data: updated };
    }

    case "RESET_PREFERENCES": {
      const reset = await resetPreferences();
      broadcastMessage({ type: "PREFERENCES_UPDATED", payload: reset });
      return { ok: true, data: reset };
    }

    case "GET_ACTIVE_SESSION": {
      const session: StoredSessionMetadata | null =
        await getActiveSessionMetadata();
      return { ok: true, data: session };
    }

    case "OPEN_SIDE_PANEL": {
      if (!chrome.sidePanel?.open) {
        return { ok: false, error: "Side panel API is unavailable." };
      }
      const windowId = message.payload?.windowId;
      if (windowId === undefined) {
        return { ok: false, error: "Window ID is required to open side panel." };
      }
      await chrome.sidePanel.open({ windowId });
      return { ok: true, data: { opened: true } };
    }

    case "START_LEARNING_SESSION": {
      const session = await startLearningSession(message.payload);
      return { ok: true, data: session };
    }

    default:
      return { ok: false, error: "Unsupported runtime message type." };
  }
}

async function startLearningSession(
  payload: StartLearningSessionMessage["payload"],
): Promise<LearningSession> {
  const prefs = await savePreferences({
    language: payload.language,
    ...(payload.languageMode ? { languageMode: payload.languageMode } : {}),
    difficultyLevel: payload.difficultyLevel,
  });

  let text = payload.text?.trim() ?? "";
  let sourceType = payload.sourceType ?? "webpage";
  let pageTitle = payload.pageTitle ?? "";
  let sourceUrl = payload.sourceUrl ?? "";

  if (!text && payload.tabId !== undefined) {
    try {
      const extracted = (await chrome.tabs.sendMessage(payload.tabId, {
        type: "EXTRACT_PAGE_CONTENT",
      } satisfies ExtensionMessage)) as ExtractedPageContent | undefined;

      if (extracted?.text) {
        text = extracted.text;
        sourceType = extracted.sourceType;
        pageTitle = extracted.pageTitle;
        sourceUrl = extracted.sourceUrl;
      }
    } catch {
      // Fallback below when content script cannot access restricted/unrefreshed pages.
    }
  }

  if (!text) {
    text = DEFAULT_SAMPLE_TEXT;
    pageTitle = pageTitle || "Sample Lesson: Photosynthesis";
  }

  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;

  const session: LearningSession = {
    id: crypto.randomUUID(),
    text,
    sourceType,
    pageTitle,
    sourceUrl,
    wordCount,
    language: prefs.language,
    languageMode: prefs.languageMode,
    difficultyLevel: prefs.difficultyLevel,
    status: "loading",
    errorMessage: null,
    translation: null,
    explanation: null,
    concepts: null,
    assessment: null,
    updatedAt: new Date().toISOString(),
  };

  // Persist only non-raw metadata; raw webpage text stays transient in memory/messages.
  await saveActiveSessionMetadata(session);
  broadcastMessage({ type: "SESSION_UPDATED", payload: session });

  try {
    const result = await runLearningPipeline({
      text,
      language: prefs.language,
      difficultyLevel: prefs.difficultyLevel,
    });

    const completed: LearningSession = {
      ...session,
      status: "ready",
      translation: result.translation,
      explanation: result.explanation,
      concepts: result.concepts,
      assessment: result.assessment,
      updatedAt: new Date().toISOString(),
    };
    await saveActiveSessionMetadata(completed);
    await recordLearningHistoryEntry({
      id: completed.id,
      title: completed.pageTitle || "Study Passage",
      sourceType: completed.sourceType,
      languageMode: completed.languageMode,
      difficultyLevel: completed.difficultyLevel,
      wordCount: completed.wordCount,
      recordedAt: completed.updatedAt,
    });
    broadcastMessage({ type: "SESSION_UPDATED", payload: completed });
    return completed;
  } catch (err) {
    const failed: LearningSession = {
      ...session,
      status: "error",
      errorMessage:
        err instanceof Error ? err.message : "Failed to connect to LinguaLearn API.",
      updatedAt: new Date().toISOString(),
    };
    await saveActiveSessionMetadata(failed);
    broadcastMessage({ type: "SESSION_UPDATED", payload: failed });
    return failed;
  }
}

function broadcastMessage(message: ExtensionMessage): void {
  try {
    void chrome.runtime.sendMessage(message).catch(() => {
      // Ignore when no popup or side panel listener is open.
    });
  } catch {
    // Ignore outside active runtime listeners.
  }
}
