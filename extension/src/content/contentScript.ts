import type {
  ExtractPageContentMessage,
  ExtractedPageContent,
} from "../types/messages";

function extractReadableText(): {
  text: string;
  sourceType: "selection" | "webpage";
} {
  const selection = window.getSelection()?.toString().trim();
  if (selection) {
    return {
      text: selection.slice(0, 15000),
      sourceType: "selection",
    };
  }

  const primaryContainer =
    document.querySelector("article") ??
    document.querySelector("main") ??
    document.body;

  const rawText = (primaryContainer?.innerText ?? "")
    .replace(/\s+\n/g, "\n")
    .trim();

  return {
    text: rawText.slice(0, 15000),
    sourceType: "webpage",
  };
}

chrome.runtime.onMessage.addListener(
  (
    message: ExtractPageContentMessage,
    _sender,
    sendResponse: (response: ExtractedPageContent) => void,
  ) => {
    if (message?.type !== "EXTRACT_PAGE_CONTENT") {
      return false;
    }

    const extracted = extractReadableText();
    sendResponse({
      text: extracted.text,
      sourceType: extracted.sourceType,
      pageTitle: document.title,
      sourceUrl: window.location.href,
    });
    return false;
  },
);
