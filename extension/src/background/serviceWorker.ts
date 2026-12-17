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
import {
  sanitizeExtractedText,
  sanitizeHttpUrl,
  sanitizePageTitle,
  validateSelectionPayload,
} from "../services/textSanitizer";
import type {
  ExtensionMessage,
  ExtractedPageContent,
  MessageResult,
  PingPayload,
  SelectionPayload,
  StartLearningSessionMessage,
} from "../types/messages";
import type {
  LearningSession,
  StoredSessionMetadata,
  UserPreferences,
} from "../types/storage";

const CONTEXT_MENU_ID = "understand-with-lingualearn";
const DEFAULT_SAMPLE_TEXT =
  "Photosynthesis is the process by which green plants convert light energy into chemical energy using chlorophyll.";

// Kept purely in service-worker memory (never written raw to chrome.storage.local).
let pendingSelection: SelectionPayload | null = null;

function registerContextMenus(): void {
  if (!chrome.contextMenus) return;
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: "Understand with LinguaLearn",
      contexts: ["selection"],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  void initializePreferences();
  registerContextMenus();
  if (chrome.sidePanel?.setPanelBehavior) {
    void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  }
});

chrome.runtime.onStartup.addListener(() => {
  void initializePreferences();
});

chrome.contextMenus?.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID) return;

  if (tab?.windowId !== undefined && chrome.sidePanel?.open) {
    void chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {
      // Side panel may already be open or blocked on unsupported windows.
    });
  }

  void handleContextMenuSelection(info, tab);
});

chrome.runtime.onMessage.addListener(
  (
    message: ExtensionMessage,
    sender,
    sendResponse: (response: MessageResult<unknown>) => void,
  ) => {
    if (sender.id && sender.id !== chrome.runtime.id) {
      sendResponse({ ok: false, error: "Untrusted message sender." });
      return false;
    }

    void handleRuntimeMessage(message, sender)
      .then(sendResponse)
      .catch((err: unknown) => {
        sendResponse({
          ok: false,
          error:
            err instanceof Error ? err.message : "Unhandled background error.",
        });
      });

    return true;
  },
);

async function handleContextMenuSelection(
  info: chrome.contextMenus.OnClickData,
  tab?: chrome.tabs.Tab,
): Promise<void> {
  const prefs = await getPreferences();
  let selectionPayload: SelectionPayload | null = null;

  if (tab?.id !== undefined) {
    try {
      const response = (await chrome.tabs.sendMessage(tab.id, {
        type: "EXTRACT_SELECTED_TEXT",
        payload: { maxLength: prefs.maxSelectionLength },
      } satisfies ExtensionMessage)) as SelectionPayload | null | undefined;

      if (response) {
        const validated = validateSelectionPayload(
          response,
          prefs.maxSelectionLength,
        );
        if (validated.valid) {
          selectionPayload = validated.payload;
        }
      }
    } catch {
      // Fall back to info.selectionText below if content script is unavailable.
    }
  }

  if (!selectionPayload && info.selectionText) {
    const validated = validateSelectionPayload(
      {
        text: info.selectionText,
        pageTitle: tab?.title ?? "",
        sourceUrl: info.pageUrl ?? tab?.url ?? "",
      },
      prefs.maxSelectionLength,
    );
    if (validated.valid) {
      selectionPayload = validated.payload;
    }
  }

  if (!selectionPayload) return;

  await dispatchSelectionToSidePanel(selectionPayload, prefs);
}

async function handleRuntimeMessage(
  message: ExtensionMessage,
  sender: chrome.runtime.MessageSender,
): Promise<MessageResult<unknown>> {
  if (!message || typeof message !== "object" || typeof message.type !== "string") {
    return { ok: false, error: "Invalid runtime message envelope." };
  }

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

    case "GET_PENDING_SELECTION": {
      return { ok: true, data: pendingSelection };
    }

    case "CLEAR_PENDING_SELECTION": {
      pendingSelection = null;
      return { ok: true, data: { cleared: true } };
    }

    case "UNDERSTAND_SELECTION": {
      const prefs = await getPreferences();
      const validated = validateSelectionPayload(
        message.payload,
        prefs.maxSelectionLength,
      );
      if (!validated.valid) {
        return { ok: false, error: validated.error };
      }

      if (sender.tab?.windowId !== undefined && chrome.sidePanel?.open) {
        try {
          await chrome.sidePanel.open({ windowId: sender.tab.windowId });
        } catch {
          // Side panel may require explicit toolbar/context menu gesture on some Chrome builds.
        }
      }

      const session = await dispatchSelectionToSidePanel(
        validated.payload,
        prefs,
      );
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

async function dispatchSelectionToSidePanel(
  selection: SelectionPayload,
  prefs: UserPreferences,
): Promise<LearningSession> {
  pendingSelection = selection;
  broadcastMessage({ type: "SELECTION_EXTRACTED", payload: selection });

  return startLearningSession({
    text: selection.text,
    sourceType: "selection",
    pageTitle: selection.pageTitle,
    sourceUrl: selection.sourceUrl,
    containsCode: selection.containsCode,
    containsMath: selection.containsMath,
    language: prefs.language,
    languageMode: prefs.languageMode,
    difficultyLevel: prefs.difficultyLevel,
  });
}

async function startLearningSession(
  payload: StartLearningSessionMessage["payload"],
): Promise<LearningSession> {
  const prefs = await savePreferences({
    language: payload.language,
    ...(payload.languageMode ? { languageMode: payload.languageMode } : {}),
    difficultyLevel: payload.difficultyLevel,
  });

  let rawText = typeof payload.text === "string" ? payload.text : "";
  let sourceType = payload.sourceType ?? "webpage";
  let pageTitle = sanitizePageTitle(payload.pageTitle);
  let sourceUrl = sanitizeHttpUrl(payload.sourceUrl);

  if (!rawText.trim() && payload.tabId !== undefined) {
    try {
      const extracted = (await chrome.tabs.sendMessage(payload.tabId, {
        type: "EXTRACT_PAGE_CONTENT",
        payload: { maxLength: prefs.maxSelectionLength },
      } satisfies ExtensionMessage)) as ExtractedPageContent | undefined;

      if (extracted?.text) {
        rawText = extracted.text;
        sourceType = extracted.sourceType;
        pageTitle = sanitizePageTitle(extracted.pageTitle);
        sourceUrl = sanitizeHttpUrl(extracted.sourceUrl);
      }
    } catch {
      // Fallback below when content script cannot access restricted/unrefreshed pages.
    }
  }

  const sanitized = sanitizeExtractedText(
    rawText.trim() ? rawText : DEFAULT_SAMPLE_TEXT,
    prefs.maxSelectionLength,
  );
  if (!rawText.trim()) {
    pageTitle = pageTitle || "Sample Lesson: Photosynthesis";
  }

  const wordCount = sanitized.text ? sanitized.text.split(/\s+/).length : 0;

  const session: LearningSession = {
    id: crypto.randomUUID(),
    text: sanitized.text,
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
      text: sanitized.text,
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
        err instanceof Error
          ? err.message
          : "Failed to connect to LinguaLearn API.",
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
