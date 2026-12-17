import { extractEducationalArticle } from "../services/articleExtractor";
import { isPdfUrl } from "../services/pdfExtractor";
import {
  clampMaxSelectionLength,
  detectCodeAndMath,
  sanitizeExtractedText,
  sanitizeHttpUrl,
  sanitizePageTitle,
} from "../services/textSanitizer";
import type { ExtractedArticlePayload } from "../types/article";
import type {
  DetectPdfDocumentMessage,
  ExtractArticleMessage,
  ExtractPageContentMessage,
  ExtractSelectedTextMessage,
  ExtractedPageContent,
  MessageResult,
  SelectionPayload,
  UnderstandSelectionMessage,
} from "../types/messages";
import type { PdfDetectionResult } from "../types/pdf";

const PREFERENCES_KEY = "lingualearn_preferences";
const DEFAULT_MAX_LENGTH = 4000;

let configuredMaxLength = DEFAULT_MAX_LENGTH;
let selectionTimer: number | null = null;
let floatingHost: HTMLDivElement | null = null;
let floatingButton: HTMLButtonElement | null = null;

function loadMaxLengthPreference(): void {
  if (!chrome.storage?.local) return;
  void chrome.storage.local
    .get(PREFERENCES_KEY)
    .then((result) => {
      const prefs = result[PREFERENCES_KEY] as
        | { maxSelectionLength?: number }
        | undefined;
      configuredMaxLength = clampMaxSelectionLength(prefs?.maxSelectionLength);
    })
    .catch(() => {
      configuredMaxLength = DEFAULT_MAX_LENGTH;
    });

  chrome.storage.onChanged?.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes[PREFERENCES_KEY]?.newValue) return;
    const prefs = changes[PREFERENCES_KEY].newValue as {
      maxSelectionLength?: number;
    };
    configuredMaxLength = clampMaxSelectionLength(prefs.maxSelectionLength);
  });
}

function isSelectionInsideCodeOrMath(selection: Selection): {
  inCode: boolean;
  inMath: boolean;
} {
  let inCode = false;
  let inMath = false;

  for (let i = 0; i < selection.rangeCount; i += 1) {
    const range = selection.getRangeAt(i);
    const node = range.commonAncestorContainer;
    const el =
      node.nodeType === Node.ELEMENT_NODE
        ? (node as Element)
        : node.parentElement;
    if (!el) continue;

    if (el.closest("pre, code, .highlight, [data-code]")) {
      inCode = true;
    }
    if (
      el.closest(".katex, .MathJax, mjx-container, math, [data-math], .math")
    ) {
      inMath = true;
    }
  }

  return { inCode, inMath };
}

function extractMathTexIfSingleFormula(selection: Selection): string | null {
  if (selection.rangeCount === 0) return null;
  const container = selection.getRangeAt(0).commonAncestorContainer;
  const el =
    container.nodeType === Node.ELEMENT_NODE
      ? (container as Element)
      : container.parentElement;
  const katexEl = el?.closest(".katex");
  const texNode = katexEl?.querySelector(
    'annotation[encoding="application/x-tex"]',
  );
  const tex = texNode?.textContent?.trim();
  return tex ? `$${tex}$` : null;
}

function getRawSelectionText(): {
  rawText: string;
  rect: DOMRect | null;
  inCode: boolean;
  inMath: boolean;
} {
  const activeEl = document.activeElement;
  if (
    activeEl instanceof HTMLTextAreaElement ||
    (activeEl instanceof HTMLInputElement &&
      activeEl.type !== "password" &&
      ["text", "search", "url", "email"].includes(activeEl.type))
  ) {
    const start = activeEl.selectionStart ?? 0;
    const end = activeEl.selectionEnd ?? 0;
    if (end > start) {
      return {
        rawText: activeEl.value.slice(start, end),
        rect: activeEl.getBoundingClientRect(),
        inCode: false,
        inMath: false,
      };
    }
  }

  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return { rawText: "", rect: null, inCode: false, inMath: false };
  }

  const { inCode, inMath } = isSelectionInsideCodeOrMath(selection);
  const texFallback = inMath ? extractMathTexIfSingleFormula(selection) : null;
  const rawText = texFallback ?? selection.toString();
  const rect = selection.getRangeAt(0).getBoundingClientRect();

  return { rawText, rect, inCode, inMath };
}

function buildSelectionPayload(
  maxLength: number = configuredMaxLength,
): { payload: SelectionPayload; rect: DOMRect | null } | null {
  const { rawText, rect, inCode, inMath } = getRawSelectionText();
  const sanitized = sanitizeExtractedText(rawText, maxLength);
  if (!sanitized.text) {
    return null;
  }

  const detected = detectCodeAndMath(sanitized.text);

  return {
    payload: {
      text: sanitized.text,
      sourceType: "selection",
      pageTitle: sanitizePageTitle(document.title),
      sourceUrl: sanitizeHttpUrl(window.location.href),
      containsCode: inCode || detected.containsCode,
      containsMath: inMath || detected.containsMath,
      truncated: sanitized.truncated,
      originalLength: sanitized.originalLength,
      capturedAt: new Date().toISOString(),
    },
    rect,
  };
}

function extractReadablePageContent(
  maxLength: number = configuredMaxLength,
): ExtractedPageContent {
  const selected = buildSelectionPayload(maxLength);
  if (selected) {
    return selected.payload;
  }

  const article = extractEducationalArticle(document, window.location.href, {
    maxTotalChars: maxLength,
  });
  if (article && article.chunks.length > 0) {
    const joined = article.chunks.map((c) => c.text).join("\n\n");
    const sanitized = sanitizeExtractedText(joined, maxLength);
    const detected = detectCodeAndMath(sanitized.text);
    return {
      text: sanitized.text,
      sourceType: "webpage",
      pageTitle: article.title,
      sourceUrl: article.sourceUrl,
      containsCode: detected.containsCode || article.stats.codeBlockCount > 0,
      containsMath:
        detected.containsMath || article.stats.mathExpressionCount > 0,
      truncated: sanitized.truncated,
      originalLength: sanitized.originalLength,
    };
  }

  const primaryContainer =
    document.querySelector("article") ??
    document.querySelector("main") ??
    document.body;

  const rawText = primaryContainer?.innerText ?? "";
  const sanitized = sanitizeExtractedText(rawText, maxLength);
  const detected = detectCodeAndMath(sanitized.text);

  return {
    text: sanitized.text,
    sourceType: "webpage",
    pageTitle: sanitizePageTitle(document.title),
    sourceUrl: sanitizeHttpUrl(window.location.href),
    containsCode: detected.containsCode,
    containsMath: detected.containsMath,
    truncated: sanitized.truncated,
    originalLength: sanitized.originalLength,
  };
}

function ensureFloatingAction(): void {
  if (floatingHost || !document.body) return;

  floatingHost = document.createElement("div");
  floatingHost.id = "lingualearn-selection-host";
  floatingHost.style.position = "fixed";
  floatingHost.style.zIndex = "2147483647";
  floatingHost.style.display = "none";

  const shadow = floatingHost.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    button {
      all: unset;
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 9999px;
      background: linear-gradient(135deg, #4f46e5, #2563eb);
      color: #ffffff;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 12px;
      font-weight: 600;
      line-height: 1.2;
      cursor: pointer;
      box-shadow: 0 8px 20px rgba(37, 99, 235, 0.28);
      border: 1px solid rgba(255, 255, 255, 0.25);
      transition: transform 0.12s ease, opacity 0.12s ease;
    }
    button:hover {
      transform: translateY(-1px);
    }
    button:active {
      transform: translateY(0);
    }
  `;

  floatingButton = document.createElement("button");
  floatingButton.type = "button";
  floatingButton.textContent = "Understand with LinguaLearn";

  floatingButton.addEventListener("mousedown", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });

  floatingButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const extracted = buildSelectionPayload(configuredMaxLength);
    if (!extracted) {
      hideFloatingAction();
      return;
    }

    const message: UnderstandSelectionMessage = {
      type: "UNDERSTAND_SELECTION",
      payload: extracted.payload,
    };
    void chrome.runtime.sendMessage(message).catch(() => {
      // Ignore transient runtime errors if extension context reloads.
    });
    hideFloatingAction();
  });

  shadow.appendChild(style);
  shadow.appendChild(floatingButton);
  document.body.appendChild(floatingHost);
}

function hideFloatingAction(): void {
  if (floatingHost) {
    floatingHost.style.display = "none";
  }
}

function positionFloatingAction(rect: DOMRect): void {
  ensureFloatingAction();
  if (!floatingHost) return;

  const top = Math.max(8, Math.min(window.innerHeight - 44, rect.bottom + 8));
  const left = Math.max(8, Math.min(window.innerWidth - 220, rect.left));

  floatingHost.style.top = `${top}px`;
  floatingHost.style.left = `${left}px`;
  floatingHost.style.display = "block";
}

function handleSelectionUpdate(): void {
  const result = buildSelectionPayload(configuredMaxLength);
  if (!result || !result.rect || result.payload.text.length < 3) {
    hideFloatingAction();
    return;
  }
  positionFloatingAction(result.rect);
}

function scheduleSelectionCheck(): void {
  if (selectionTimer !== null) {
    window.clearTimeout(selectionTimer);
  }
  selectionTimer = window.setTimeout(handleSelectionUpdate, 180);
}

loadMaxLengthPreference();

document.addEventListener("mouseup", scheduleSelectionCheck);
document.addEventListener("keyup", scheduleSelectionCheck);
document.addEventListener("scroll", hideFloatingAction, { passive: true });
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    hideFloatingAction();
  }
});

chrome.runtime.onMessage.addListener(
  (
    message:
      | ExtractPageContentMessage
      | ExtractSelectedTextMessage
      | ExtractArticleMessage
      | DetectPdfDocumentMessage,
    _sender,
    sendResponse: (
      response:
        | ExtractedPageContent
        | SelectionPayload
        | MessageResult<ExtractedArticlePayload>
        | PdfDetectionResult
        | null,
    ) => void,
  ) => {
    if (message?.type === "DETECT_PDF_DOCUMENT") {
      const safeUrl = sanitizeHttpUrl(window.location.href);
      const title = sanitizePageTitle(document.title);
      if (document.contentType === "application/pdf") {
        sendResponse({
          isPdf: true,
          url: safeUrl,
          title,
          reason: "content_type",
        });
        return false;
      }

      const embedPdf = document.querySelector<HTMLEmbedElement | HTMLIFrameElement>(
        'embed[type="application/pdf"], object[type="application/pdf"], iframe[src*=".pdf"]',
      );
      if (embedPdf) {
        const embedSrc =
          embedPdf.getAttribute("src") ?? embedPdf.getAttribute("data") ?? "";
        const resolvedUrl = embedSrc
          ? sanitizeHttpUrl(new URL(embedSrc, window.location.href).toString())
          : safeUrl;
        sendResponse({
          isPdf: Boolean(resolvedUrl),
          url: resolvedUrl,
          title,
          reason: resolvedUrl ? "embed_viewer" : "not_pdf",
        });
        return false;
      }

      sendResponse({
        isPdf: isPdfUrl(safeUrl),
        url: safeUrl,
        title,
        reason: isPdfUrl(safeUrl) ? "file_extension" : "not_pdf",
      });
      return false;
    }
    if (message?.type === "EXTRACT_SELECTED_TEXT") {
      const limit = clampMaxSelectionLength(
        message.payload?.maxLength ?? configuredMaxLength,
      );
      const selected = buildSelectionPayload(limit);
      sendResponse(selected ? selected.payload : null);
      return false;
    }

    if (message?.type === "EXTRACT_PAGE_CONTENT") {
      const limit = clampMaxSelectionLength(
        message.payload?.maxLength ?? configuredMaxLength,
      );
      sendResponse(extractReadablePageContent(limit));
      return false;
    }

    if (message?.type === "EXTRACT_ARTICLE") {
      const article = extractEducationalArticle(
        document,
        window.location.href,
        {
          maxChunkChars: message.payload?.maxChunkChars,
          maxTotalChars: message.payload?.maxTotalChars,
        },
      );
      if (!article) {
        sendResponse({
          ok: false,
          error:
            "No readable article content found on this page. Try selecting a paragraph instead.",
        });
        return false;
      }
      sendResponse({ ok: true, data: article });
      return false;
    }

    return false;
  },
);
