import type {
  ExtractPageContentMessage,
  ExtractSelectedTextMessage,
  ExtractedPageContent,
  SelectionPayload,
  UnderstandSelectionMessage,
} from "../types/messages";

const PREFERENCES_KEY = "lingualearn_preferences";
const DEFAULT_MAX_LENGTH = 4000;
const MIN_LIMIT = 500;
const MAX_LIMIT = 15000;

const CONTROL_CHARS_RE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\uFEFF]/g;
const EXCESS_NEWLINES_RE = /\n{4,}/g;
const CODE_SIGNAL_RE =
  /(```[\s\S]*```|=>|\b(function|const|let|var|def|class|return|import|export|async|await|public|private|struct)\b\s+[A-Za-z_$]|\{\s*\n|\n\s{2,}[A-Za-z_$].*[;:])/;
const MATH_SIGNAL_RE =
  /([∑∏∫√∞≈≠≤≥±×÷∂∇∈∉⊂⊆∪∩∀∃αβγδθλμπσφω]|\\[A-Za-z]+\{?|\$\$[\s\S]+?\$\$|\$[^$\n]+\$|[A-Za-z0-9)\]]\s*[=^]\s*[A-Za-z0-9(\\-])/;

let configuredMaxLength = DEFAULT_MAX_LENGTH;
let selectionTimer: number | null = null;
let floatingHost: HTMLDivElement | null = null;
let floatingButton: HTMLButtonElement | null = null;

function clampLimit(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_MAX_LENGTH;
  }
  return Math.min(MAX_LIMIT, Math.max(MIN_LIMIT, Math.floor(value)));
}

function loadMaxLengthPreference(): void {
  if (!chrome.storage?.local) return;
  void chrome.storage.local
    .get(PREFERENCES_KEY)
    .then((result) => {
      const prefs = result[PREFERENCES_KEY] as
        | { maxSelectionLength?: unknown }
        | undefined;
      configuredMaxLength = clampLimit(prefs?.maxSelectionLength);
    })
    .catch(() => {
      configuredMaxLength = DEFAULT_MAX_LENGTH;
    });

  chrome.storage.onChanged?.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes[PREFERENCES_KEY]?.newValue) return;
    const prefs = changes[PREFERENCES_KEY].newValue as {
      maxSelectionLength?: unknown;
    };
    configuredMaxLength = clampLimit(prefs.maxSelectionLength);
  });
}

function sanitizeText(
  rawText: string,
  maxLength: number,
): { text: string; truncated: boolean; originalLength: number } {
  const limit = clampLimit(maxLength);
  const normalized = rawText
    .replace(/\r\n?/g, "\n")
    .replace(CONTROL_CHARS_RE, "")
    .replace(EXCESS_NEWLINES_RE, "\n\n\n")
    .trim();

  const originalLength = normalized.length;
  if (originalLength <= limit) {
    return { text: normalized, truncated: false, originalLength };
  }

  const sliced = Array.from(normalized).slice(0, limit).join("").trimEnd();
  return { text: sliced, truncated: true, originalLength };
}

function sanitizeUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString().slice(0, 1000);
    }
    return "";
  } catch {
    return "";
  }
}

function sanitizeTitle(rawTitle: string): string {
  return rawTitle
    .replace(CONTROL_CHARS_RE, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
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
      el.closest(
        ".katex, .MathJax, mjx-container, math, [data-math], .math",
      )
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
  const sanitized = sanitizeText(rawText, maxLength);
  if (!sanitized.text) {
    return null;
  }

  const containsCode = inCode || CODE_SIGNAL_RE.test(sanitized.text);
  const containsMath = inMath || MATH_SIGNAL_RE.test(sanitized.text);

  return {
    payload: {
      text: sanitized.text,
      sourceType: "selection",
      pageTitle: sanitizeTitle(document.title),
      sourceUrl: sanitizeUrl(window.location.href),
      containsCode,
      containsMath,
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

  const primaryContainer =
    document.querySelector("article") ??
    document.querySelector("main") ??
    document.body;

  const rawText = primaryContainer?.innerText ?? "";
  const sanitized = sanitizeText(rawText, maxLength);

  return {
    text: sanitized.text,
    sourceType: "webpage",
    pageTitle: sanitizeTitle(document.title),
    sourceUrl: sanitizeUrl(window.location.href),
    containsCode: CODE_SIGNAL_RE.test(sanitized.text),
    containsMath: MATH_SIGNAL_RE.test(sanitized.text),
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
    // Keep browser selection intact when clicking the floating action.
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
    message: ExtractPageContentMessage | ExtractSelectedTextMessage,
    _sender,
    sendResponse: (
      response: ExtractedPageContent | SelectionPayload | null,
    ) => void,
  ) => {
    if (message?.type === "EXTRACT_SELECTED_TEXT") {
      const limit = clampLimit(
        message.payload?.maxLength ?? configuredMaxLength,
      );
      const selected = buildSelectionPayload(limit);
      sendResponse(selected ? selected.payload : null);
      return false;
    }

    if (message?.type === "EXTRACT_PAGE_CONTENT") {
      const limit = clampLimit(
        message.payload?.maxLength ?? configuredMaxLength,
      );
      sendResponse(extractReadablePageContent(limit));
      return false;
    }

    return false;
  },
);
