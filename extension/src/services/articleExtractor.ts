import { Readability } from "@mozilla/readability";
import type {
  ArticleBlock,
  ArticleChunk,
  ArticleExtractionStats,
  ExtractedArticlePayload,
} from "../types/article";
import {
  detectCodeAndMath,
  sanitizeExtractedText,
  sanitizeHttpUrl,
  sanitizePageTitle,
} from "./textSanitizer";

const NOISE_SELECTORS = [
  "nav",
  "footer",
  "aside",
  '[role="navigation"]',
  '[role="banner"]',
  '[role="complementary"]',
  '[role="menu"]',
  '[role="menubar"]',
  '[role="dialog"]',
  '[aria-label*="breadcrumb" i]',
  '[aria-label*="pagination" i]',
  ".advertisement",
  ".ad-banner",
  ".ads",
  '[class*="ad-slot" i]',
  '[class*="cookie" i]',
  '[id*="cookie" i]',
  '[class*="newsletter" i]',
  '[class*="subscribe" i]',
  '[class*="social-share" i]',
  '[class*="share-buttons" i]',
  ".sidebar",
  "#sidebar",
  ".table-of-contents",
  ".toc",
  "#toc",
  ".comments",
  "#comments",
  ".related-posts",
  "button",
  "form",
  "script:not([type*='math/tex'])",
  "style",
  "noscript",
  "iframe",
].join(", ");

const CODE_GUTTER_SELECTORS = [
  ".linenos",
  ".linenr",
  ".hljs-ln-numbers",
  ".line-numbers-rows",
  ".gutter",
  ".copy-button",
  ".copy-code",
].join(", ");

const UI_NOISE_PHRASES = new Set([
  "copy",
  "copied",
  "copy code",
  "edit this page",
  "share",
  "advertisement",
  "skip to content",
  "skip to main content",
  "table of contents",
  "read more",
  "previous",
  "next",
]);

const DEFAULT_CHUNK_CHAR_LIMIT = 1200;

export interface ExtractArticleOptions {
  maxChunkChars?: number;
  maxTotalChars?: number;
}

export function extractEducationalArticle(
  doc: Document,
  sourceUrl: string,
  options: ExtractArticleOptions = {},
): ExtractedArticlePayload | null {
  const maxChunkChars = Math.max(
    400,
    Math.min(4000, options.maxChunkChars ?? DEFAULT_CHUNK_CHAR_LIMIT),
  );
  const maxTotalChars = Math.max(1500, options.maxTotalChars ?? 24000);

  const clonedDoc = doc.cloneNode(true) as Document;
  preprocessDocument(clonedDoc);

  let usedReadability = false;
  let readabilityTitle = "";
  let byline: string | null = null;
  let siteName: string | null = null;
  let contentRoot: Element | null = null;

  try {
    const readabilityClone = clonedDoc.cloneNode(true) as Document;
    const parsed = new Readability(readabilityClone, {
      charThreshold: 80,
      keepClasses: true,
    }).parse();

    if (parsed?.content) {
      const parser = new DOMParser();
      const parsedHtml = parser.parseFromString(parsed.content, "text/html");
      const candidateBlocks = extractOrderedBlocks(
        parsedHtml.body,
        maxTotalChars,
      );
      if (candidateBlocks.length > 0) {
        usedReadability = true;
        readabilityTitle = sanitizePageTitle(parsed.title ?? "");
        byline = parsed.byline ? sanitizePageTitle(parsed.byline) : null;
        siteName = parsed.siteName ? sanitizePageTitle(parsed.siteName) : null;
        contentRoot = parsedHtml.body;
      }
    }
  } catch {
    usedReadability = false;
  }

  if (!contentRoot) {
    contentRoot = findSemanticRoot(clonedDoc);
  }

  if (!contentRoot) {
    return null;
  }

  const rawTitle =
    readabilityTitle ||
    sanitizePageTitle(contentRoot.querySelector("h1")?.textContent ?? "") ||
    sanitizePageTitle(doc.title);
  const title = rawTitle || "Extracted Educational Article";

  const blocks = extractOrderedBlocks(contentRoot, maxTotalChars);
  if (blocks.length === 0) {
    return null;
  }

  // Avoid repeating the exact article title as the very first H1 block.
  if (
    blocks[0]?.type === "heading" &&
    blocks[0].text.toLowerCase() === title.toLowerCase()
  ) {
    blocks.shift();
  }

  if (blocks.length === 0) {
    return null;
  }

  const chunks = segmentBlocksIntoChunks(blocks, maxChunkChars);
  const stats = computeStats(blocks, chunks);
  const previewText = buildPreviewText(blocks);

  return {
    title,
    byline,
    siteName,
    sourceUrl: sanitizeHttpUrl(sourceUrl),
    sourceType: "webpage",
    usedReadability,
    blocks,
    chunks,
    previewText,
    stats,
    extractedAt: new Date().toISOString(),
  };
}

function preprocessDocument(doc: Document): void {
  normalizeMathElements(doc);
  normalizeCodeBlocks(doc);

  for (const el of Array.from(doc.querySelectorAll(NOISE_SELECTORS))) {
    el.remove();
  }

  // Remove site-level <header> banners that do not contain a primary article H1.
  for (const header of Array.from(doc.querySelectorAll("header"))) {
    const insideArticle = Boolean(header.closest("article, main"));
    const hasH1 = Boolean(header.querySelector("h1"));
    if (!insideArticle || !hasH1) {
      header.remove();
    }
  }
}

function normalizeMathElements(doc: Document): void {
  // 1. KaTeX blocks and inline formulas
  for (const katex of Array.from(doc.querySelectorAll(".katex-display, .katex"))) {
    if (!katex.isConnected) continue;
    const isDisplay =
      katex.classList.contains("katex-display") ||
      Boolean(katex.closest(".katex-display"));
    const texAnnotation = katex.querySelector(
      'annotation[encoding="application/x-tex"]',
    );
    const tex = texAnnotation?.textContent?.trim();
    if (!tex) continue;

    if (isDisplay) {
      const marker = doc.createElement("div");
      marker.setAttribute("data-lingualearn-math", "block");
      marker.textContent = `$$${tex}$$`;
      katex.replaceWith(marker);
    } else {
      const span = doc.createElement("span");
      span.setAttribute("data-lingualearn-math", "inline");
      span.textContent = `$${tex}$`;
      katex.replaceWith(span);
    }
  }

  // 2. MathJax script[type*="math/tex"] tags
  for (const mathScript of Array.from(
    doc.querySelectorAll('script[type*="math/tex"]'),
  )) {
    const tex = mathScript.textContent?.trim();
    if (!tex) {
      mathScript.remove();
      continue;
    }
    const isDisplay = (mathScript.getAttribute("type") ?? "").includes(
      "mode=display",
    );
    const replacement = doc.createElement(isDisplay ? "div" : "span");
    replacement.setAttribute(
      "data-lingualearn-math",
      isDisplay ? "block" : "inline",
    );
    replacement.textContent = isDisplay ? `$$${tex}$$` : `$${tex}$`;
    mathScript.replaceWith(replacement);
  }

  // 3. Remaining MathML <math> elements
  for (const mathEl of Array.from(doc.querySelectorAll("math"))) {
    if (!mathEl.isConnected) continue;
    const tex = mathEl
      .querySelector('annotation[encoding="application/x-tex"]')
      ?.textContent?.trim();
    const expr = tex || mathEl.textContent?.replace(/\s+/g, " ").trim() || "";
    if (!expr) continue;

    const isDisplay = mathEl.getAttribute("display") === "block";
    const replacement = doc.createElement(isDisplay ? "div" : "span");
    replacement.setAttribute(
      "data-lingualearn-math",
      isDisplay ? "block" : "inline",
    );
    replacement.textContent = tex
      ? isDisplay
        ? `$$${tex}$$`
        : `$${tex}$`
      : expr;
    mathEl.replaceWith(replacement);
  }
}

function normalizeCodeBlocks(doc: Document): void {
  for (const pre of Array.from(doc.querySelectorAll("pre"))) {
    for (const gutter of Array.from(pre.querySelectorAll(CODE_GUTTER_SELECTORS))) {
      gutter.remove();
    }

    const codeChild = pre.querySelector("code");
    const classSource = `${pre.className} ${codeChild?.className ?? ""}`;
    const langMatch = classSource.match(/(?:language-|lang-)([A-Za-z0-9_+-]+)/i);
    if (langMatch?.[1]) {
      pre.setAttribute("data-lingualearn-lang", langMatch[1].toLowerCase());
    }
  }
}

function findSemanticRoot(doc: Document): Element | null {
  const candidates = [
    "article",
    "main",
    '[role="main"]',
    ".markdown-body",
    ".doc-content",
    ".docs-content",
    ".post-content",
    ".entry-content",
    ".article-content",
  ];
  for (const selector of candidates) {
    const match = doc.querySelector(selector);
    if (match && (match.textContent?.trim().length ?? 0) >= 60) {
      return match;
    }
  }
  return doc.body;
}

function extractOrderedBlocks(
  root: Element,
  maxTotalChars: number,
): ArticleBlock[] {
  const blocks: ArticleBlock[] = [];
  let accumulatedChars = 0;
  let counter = 0;

  const pushBlock = (block: ArticleBlock, textSize: number): boolean => {
    if (accumulatedChars + textSize > maxTotalChars && blocks.length > 0) {
      return false;
    }
    blocks.push(block);
    accumulatedChars += textSize;
    return true;
  };

  const walk = (node: Element): boolean => {
    const tag = node.tagName.toUpperCase();

    if (node.getAttribute("data-lingualearn-math") === "block") {
      const expr = sanitizeExtractedText(node.textContent ?? "", 2000).text;
      if (expr) {
        counter += 1;
        return pushBlock(
          { id: `blk-${counter}`, type: "math", expression: expr },
          expr.length,
        );
      }
      return true;
    }

    if (/^H[1-6]$/.test(tag)) {
      const text = sanitizeExtractedText(
        (node.textContent ?? "").replace(/\s+/g, " "),
        400,
      ).text;
      if (isMeaningfulText(text, 2)) {
        counter += 1;
        return pushBlock(
          {
            id: `blk-${counter}`,
            type: "heading",
            level: Number(tag.slice(1)),
            text,
          },
          text.length,
        );
      }
      return true;
    }

    if (tag === "PRE") {
      const code = sanitizeExtractedText(node.textContent ?? "", 6000).text;
      if (code) {
        const lang = node.getAttribute("data-lingualearn-lang");
        counter += 1;
        return pushBlock(
          {
            id: `blk-${counter}`,
            type: "code",
            language: lang || null,
            code,
          },
          code.length,
        );
      }
      return true;
    }

    if (tag === "UL" || tag === "OL") {
      const items: string[] = [];
      for (const li of Array.from(node.querySelectorAll("li"))) {
        // Only handle top-level or direct meaningful list items without double-counting nested lists.
        if (li.closest("ul, ol") !== node) continue;
        const itemText = sanitizeExtractedText(
          (li.textContent ?? "").replace(/\s+/g, " "),
          800,
        ).text;
        if (isMeaningfulText(itemText, 2)) {
          items.push(itemText);
        }
      }
      if (items.length > 0) {
        counter += 1;
        const totalSize = items.reduce((sum, item) => sum + item.length, 0);
        return pushBlock(
          {
            id: `blk-${counter}`,
            type: "list",
            ordered: tag === "OL",
            items,
          },
          totalSize,
        );
      }
      return true;
    }

    if (tag === "P" || tag === "BLOCKQUOTE") {
      // If a blockquote wraps nested paragraphs/lists, walk its children cleanly instead.
      if (tag === "BLOCKQUOTE" && node.querySelector("p, ul, ol, pre")) {
        for (const child of Array.from(node.children)) {
          if (!walk(child)) return false;
        }
        return true;
      }

      const text = sanitizeExtractedText(
        (node.textContent ?? "").replace(/\s+/g, " "),
        4000,
      ).text;
      if (isMeaningfulText(text, 12)) {
        const { containsMath } = detectCodeAndMath(text);
        counter += 1;
        return pushBlock(
          {
            id: `blk-${counter}`,
            type: "paragraph",
            text,
            containsMath,
          },
          text.length,
        );
      }
      return true;
    }

    // For generic containers (div, section, article, main), walk children in order.
    if (node.children.length > 0) {
      for (const child of Array.from(node.children)) {
        if (!walk(child)) return false;
      }
      return true;
    }

    // Leaf text container (e.g., markdown div without <p>)
    const leafText = sanitizeExtractedText(
      (node.textContent ?? "").replace(/\s+/g, " "),
      3000,
    ).text;
    if (isMeaningfulText(leafText, 25)) {
      const { containsMath } = detectCodeAndMath(leafText);
      counter += 1;
      return pushBlock(
        {
          id: `blk-${counter}`,
          type: "paragraph",
          text: leafText,
          containsMath,
        },
        leafText.length,
      );
    }

    return true;
  };

  walk(root);
  return blocks;
}

function isMeaningfulText(text: string, minLength: number): boolean {
  if (!text || text.length < minLength) return false;
  if (UI_NOISE_PHRASES.has(text.toLowerCase())) return false;
  return true;
}

export function formatBlockAsText(block: ArticleBlock): string {
  switch (block.type) {
    case "heading":
      return `${"#".repeat(Math.min(6, Math.max(1, block.level)))} ${block.text}`;
    case "paragraph":
      return block.text;
    case "list":
      return block.items
        .map((item, idx) => (block.ordered ? `${idx + 1}. ${item}` : `- ${item}`))
        .join("\n");
    case "code":
      return `\`\`\`${block.language ?? ""}\n${block.code}\n\`\`\``;
    case "math":
      return block.expression;
  }
}

export function segmentBlocksIntoChunks(
  blocks: ArticleBlock[],
  maxChunkChars: number = DEFAULT_CHUNK_CHAR_LIMIT,
): ArticleChunk[] {
  const chunks: ArticleChunk[] = [];
  let currentBlocks: ArticleBlock[] = [];
  let currentChars = 0;
  let currentHeading: string | null = null;
  let activeSectionHeading: string | null = null;

  const flush = () => {
    if (currentBlocks.length === 0) return;
    const text = currentBlocks.map(formatBlockAsText).join("\n\n");
    const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
    const containsCode = currentBlocks.some((b) => b.type === "code");
    const containsMath = currentBlocks.some(
      (b) => b.type === "math" || (b.type === "paragraph" && Boolean(b.containsMath)),
    );

    chunks.push({
      id: `chunk-${chunks.length + 1}`,
      index: chunks.length + 1,
      heading: currentHeading,
      blocks: currentBlocks,
      text,
      wordCount,
      charCount: text.length,
      containsCode,
      containsMath,
    });

    currentBlocks = [];
    currentChars = 0;
    currentHeading = activeSectionHeading;
  };

  for (const block of blocks) {
    const blockText = formatBlockAsText(block);
    const blockLen = blockText.length;

    if (block.type === "heading") {
      activeSectionHeading = block.text;
      if (block.level <= 3 && currentBlocks.length > 0 && currentChars >= 250) {
        flush();
      }
      if (!currentHeading) {
        currentHeading = block.text;
      }
    } else if (
      currentBlocks.length > 0 &&
      currentChars + blockLen + 2 > maxChunkChars
    ) {
      flush();
    }

    currentBlocks.push(block);
    currentChars += blockLen + 2;
  }

  flush();
  return chunks;
}

function computeStats(
  blocks: ArticleBlock[],
  chunks: ArticleChunk[],
): ArticleExtractionStats {
  let headingCount = 0;
  let paragraphCount = 0;
  let listCount = 0;
  let codeBlockCount = 0;
  let mathExpressionCount = 0;

  for (const block of blocks) {
    if (block.type === "heading") headingCount += 1;
    else if (block.type === "paragraph") {
      paragraphCount += 1;
      if (block.containsMath) mathExpressionCount += 1;
    } else if (block.type === "list") listCount += 1;
    else if (block.type === "code") codeBlockCount += 1;
    else if (block.type === "math") mathExpressionCount += 1;
  }

  const wordCount = chunks.reduce((sum, c) => sum + c.wordCount, 0);
  const charCount = chunks.reduce((sum, c) => sum + c.charCount, 0);

  return {
    headingCount,
    paragraphCount,
    listCount,
    codeBlockCount,
    mathExpressionCount,
    chunkCount: chunks.length,
    wordCount,
    charCount,
  };
}

function buildPreviewText(blocks: ArticleBlock[]): string {
  const snippet = blocks
    .slice(0, 3)
    .map(formatBlockAsText)
    .join("\n\n");
  return snippet.length > 360 ? `${snippet.slice(0, 357)}...` : snippet;
}
