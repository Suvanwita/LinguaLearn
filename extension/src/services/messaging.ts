import { isPdfUrl } from "./pdfExtractor";
import {
  detectCodeAndMath,
  sanitizeExtractedText,
  sanitizeHttpUrl,
  sanitizePageTitle,
} from "./textSanitizer";
import type { ExtractedArticlePayload } from "../types/article";
import type {
  ExtensionMessage,
  ExtractedPageContent,
  MessageResult,
} from "../types/messages";
import type { PdfDetectionResult } from "../types/pdf";
import { DEFAULT_MAX_SELECTION_LENGTH } from "../types/storage";

export function isExtensionContext(): boolean {
  return typeof chrome !== "undefined" && Boolean(chrome.runtime?.id);
}

export async function sendRuntimeMessage<T>(
  message: ExtensionMessage,
): Promise<MessageResult<T>> {
  if (!isExtensionContext()) {
    return {
      ok: false,
      error: "Extension runtime is unavailable outside Chrome.",
    };
  }

  try {
    const response = (await chrome.runtime.sendMessage(message)) as
      | MessageResult<T>
      | undefined;
    if (!response) {
      return { ok: false, error: "No response from background service worker." };
    }
    return response;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Runtime message failed.",
    };
  }
}

export async function getActiveTab(): Promise<chrome.tabs.Tab | null> {
  if (typeof chrome === "undefined" || !chrome.tabs?.query) {
    return null;
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab ?? null;
}

export async function extractFromTab(
  tabId: number,
  maxLength: number = DEFAULT_MAX_SELECTION_LENGTH,
): Promise<MessageResult<ExtractedPageContent>> {
  if (typeof chrome === "undefined" || !chrome.tabs?.sendMessage) {
    return { ok: false, error: "Chrome tabs API unavailable." };
  }

  try {
    const raw = (await chrome.tabs.sendMessage(tabId, {
      type: "EXTRACT_PAGE_CONTENT",
      payload: { maxLength },
    } satisfies ExtensionMessage)) as ExtractedPageContent | undefined;

    if (!raw || typeof raw.text !== "string") {
      return { ok: false, error: "No readable educational text found on this tab." };
    }

    const sanitized = sanitizeExtractedText(raw.text, maxLength);
    if (!sanitized.text) {
      return { ok: false, error: "Selected text was empty after sanitization." };
    }

    const detected = detectCodeAndMath(sanitized.text);
    const sourceType =
      raw.sourceType === "selection" ||
      raw.sourceType === "pdf" ||
      raw.sourceType === "webpage"
        ? raw.sourceType
        : "webpage";

    return {
      ok: true,
      data: {
        text: sanitized.text,
        sourceType,
        pageTitle: sanitizePageTitle(raw.pageTitle),
        sourceUrl: sanitizeHttpUrl(raw.sourceUrl),
        containsCode: Boolean(raw.containsCode) || detected.containsCode,
        containsMath: Boolean(raw.containsMath) || detected.containsMath,
        truncated: Boolean(raw.truncated) || sanitized.truncated,
        originalLength: raw.originalLength ?? sanitized.originalLength,
      },
    };
  } catch {
    return {
      ok: false,
      error:
        "Cannot access this page directly (e.g. chrome:// page or unrefreshed tab). Refresh the tab or paste text in the side panel.",
    };
  }
}

export async function extractArticleFromTab(
  tabId: number,
  options?: { maxChunkChars?: number; maxTotalChars?: number },
): Promise<MessageResult<ExtractedArticlePayload>> {
  if (typeof chrome === "undefined" || !chrome.tabs?.sendMessage) {
    return { ok: false, error: "Chrome tabs API unavailable." };
  }

  try {
    const response = (await chrome.tabs.sendMessage(tabId, {
      type: "EXTRACT_ARTICLE",
      payload: options,
    } satisfies ExtensionMessage)) as
      | MessageResult<ExtractedArticlePayload>
      | undefined;

    if (!response) {
      return {
        ok: false,
        error: "No response from page content script. Refresh the tab and retry.",
      };
    }

    return response;
  } catch {
    return {
      ok: false,
      error:
        "Cannot extract this page (restricted page, login gate, or unrefreshed tab). Respecting site boundaries—try selecting visible text instead.",
    };
  }
}

export async function detectPdfInActiveTab(): Promise<PdfDetectionResult> {
  const tab = await getActiveTab();
  const safeTabUrl = sanitizeHttpUrl(tab?.url ?? "");
  const safeTitle = sanitizePageTitle(tab?.title ?? "");

  if (safeTabUrl && isPdfUrl(safeTabUrl)) {
    return {
      isPdf: true,
      url: safeTabUrl,
      title: safeTitle,
      reason: "file_extension",
    };
  }

  if (tab?.id !== undefined && typeof chrome !== "undefined" && chrome.tabs?.sendMessage) {
    try {
      const detected = (await chrome.tabs.sendMessage(tab.id, {
        type: "DETECT_PDF_DOCUMENT",
      } satisfies ExtensionMessage)) as PdfDetectionResult | undefined;
      if (detected) {
        return detected;
      }
    } catch {
      // Content script unavailable on built-in PDF viewer or restricted tabs.
    }
  }

  return {
    isPdf: false,
    url: safeTabUrl,
    title: safeTitle,
    reason: "not_pdf",
  };
}

export async function openExtensionSidePanel(
  windowId?: number,
): Promise<MessageResult<{ opened: boolean }>> {
  if (typeof chrome === "undefined" || !chrome.sidePanel?.open) {
    return {
      ok: false,
      error: "Chrome Side Panel API is unavailable outside Chrome.",
    };
  }

  try {
    let targetWindowId = windowId;
    if (targetWindowId === undefined && chrome.windows?.getCurrent) {
      const currentWindow = await chrome.windows.getCurrent();
      targetWindowId = currentWindow.id;
    }

    if (targetWindowId === undefined) {
      const tab = await getActiveTab();
      targetWindowId = tab?.windowId;
    }

    if (targetWindowId === undefined) {
      return { ok: false, error: "Could not resolve active Chrome window." };
    }

    await chrome.sidePanel.open({ windowId: targetWindowId });
    return { ok: true, data: { opened: true } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to open side panel.",
    };
  }
}
