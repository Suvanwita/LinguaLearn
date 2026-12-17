import type {
  ExtensionMessage,
  ExtractedPageContent,
  MessageResult,
} from "../types/messages";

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
): Promise<MessageResult<ExtractedPageContent>> {
  if (typeof chrome === "undefined" || !chrome.tabs?.sendMessage) {
    return { ok: false, error: "Chrome tabs API unavailable." };
  }

  try {
    const result = (await chrome.tabs.sendMessage(tabId, {
      type: "EXTRACT_PAGE_CONTENT",
    } satisfies ExtensionMessage)) as ExtractedPageContent | undefined;

    if (!result?.text) {
      return { ok: false, error: "No readable educational text found on this tab." };
    }
    return { ok: true, data: result };
  } catch {
    return {
      ok: false,
      error:
        "Cannot access this page directly (e.g. chrome:// page or unrefreshed tab). Refresh the tab or paste text in the side panel.",
    };
  }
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
