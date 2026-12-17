import type {
  ExtractedPdfDocument,
  PdfBlock,
  PdfChunk,
  PdfExtractionStats,
  PdfPageData,
} from "../types/pdf";
import {
  detectCodeAndMath,
  sanitizeExtractedText,
  sanitizeHttpUrl,
  sanitizePageTitle,
} from "./textSanitizer";

const MONOSPACE_FONT_RE =
  /(courier|consolas|mono|fira\s?code|jetbrains|menlo|monaco|source\s?code|inconsolata|dejavu\s?sans\s?mono)/i;
const MATH_FONT_RE =
  /(cmmi|cmsy|cmex|msam|msbm|math|symbol|stix|cambria\s?math|euler)/i;
const STANDALONE_MATH_LINE_RE =
  /^(\$\$[\s\S]+\$\$|\$[^$\n]+\$|[A-Za-z0-9()[\]{}.,+\-*/^_∑∏∫√∞≈≠≤≥±×÷∂∇∈∉⊂⊆∪∩∀∃αβγδθλμπσφω\s]{1,}=[A-Za-z0-9()[\]{}.,+\-*/^_∑∏∫√∞≈≠≤≥±×÷∂∇∈∉⊂⊆∪∩∀∃αβγδθλμπσφω\s]{1,})$/;

export const OCR_NOT_SUPPORTED_MESSAGE =
  "This PDF appears to be scanned or image-based (no selectable text layer found). OCR is not supported in the MVP.";

export interface PdfTextToken {
  str: string;
  x: number;
  y: number;
  width: number;
  fontSize: number;
  fontFamily: string;
  hasEOL?: boolean;
}

export interface PdfLine {
  y: number;
  xStart: number;
  xEnd: number;
  fontSize: number;
  text: string;
  isMonospace: boolean;
  hasMathFont: boolean;
}

export interface PdfExtractOptions {
  fileName?: string;
  sourceUrl?: string;
  maxPages?: number;
  maxChunkChars?: number;
  workerSrc?: string;
  disableWorker?: boolean;
  pdfjsModule?: PdfJsLike;
}

export interface PdfJsLike {
  GlobalWorkerOptions?: { workerSrc: string };
  getDocument: (src: Record<string, unknown>) => {
    promise: Promise<PdfDocumentLike>;
  };
}

export interface PdfDocumentLike {
  numPages: number;
  getMetadata?: () => Promise<{ info?: object }>;
  getPage: (pageNumber: number) => Promise<PdfPageLike>;
  destroy?: () => Promise<void> | void;
}

export interface PdfPageLike {
  getTextContent: () => Promise<{
    items: Array<Record<string, unknown>>;
    styles?: Record<string, { fontFamily?: string }>;
  }>;
}

export function isPdfSignature(bytes: Uint8Array): boolean {
  if (bytes.length < 5) return false;
  const searchLimit = Math.min(bytes.length, 1024);
  const headerSlice = bytes.subarray(0, searchLimit);
  const decoded = new TextDecoder("ascii", { fatal: false }).decode(
    headerSlice,
  );
  return decoded.includes("%PDF-");
}

export function isPdfUrl(rawUrl: string): boolean {
  const safe = sanitizeHttpUrl(rawUrl);
  if (!safe) return false;
  try {
    const parsed = new URL(safe);
    return /\.pdf($|[?#])/i.test(parsed.pathname + parsed.search);
  } catch {
    return false;
  }
}

export async function extractPdfFromBytes(
  bytes: Uint8Array,
  options: PdfExtractOptions = {},
): Promise<ExtractedPdfDocument> {
  if (!isPdfSignature(bytes)) {
    throw new Error(
      "Unsupported file or response: valid %PDF- header not found.",
    );
  }

  const pdfjs = options.pdfjsModule ?? (await import("pdfjs-dist"));
  if (options.workerSrc && pdfjs.GlobalWorkerOptions) {
    pdfjs.GlobalWorkerOptions.workerSrc = options.workerSrc;
  }

  // Clone bytes so PDF.js worker transfer cannot detach caller's buffer.
  const dataCopy = new Uint8Array(bytes);
  const loadingTask = pdfjs.getDocument({
    data: dataCopy,
    ...(options.disableWorker ? { disableWorker: true } : {}),
  });

  const pdfDoc = await loadingTask.promise;
  try {
    return await extractPdfDocument(pdfDoc, options);
  } finally {
    await pdfDoc.destroy?.();
  }
}

export async function extractPdfDocument(
  pdfDoc: PdfDocumentLike,
  options: PdfExtractOptions = {},
): Promise<ExtractedPdfDocument> {
  const totalPages = pdfDoc.numPages;
  const pageLimit = Math.min(totalPages, options.maxPages ?? 50);
  const maxChunkChars = Math.max(
    400,
    Math.min(4000, options.maxChunkChars ?? 1200),
  );

  let metadataTitle = "";
  try {
    const meta = await pdfDoc.getMetadata?.();
    const info = meta?.info as Record<string, unknown> | undefined;
    const rawTitle = info?.Title;
    if (typeof rawTitle === "string") {
      metadataTitle = sanitizePageTitle(rawTitle);
    }
  } catch {
    metadataTitle = "";
  }

  const pages: PdfPageData[] = [];
  for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber += 1) {
    const page = await pdfDoc.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const tokens = normalizeTextItems(
      textContent.items,
      textContent.styles ?? {},
    );
    const pageData = buildPdfPageData(pageNumber, tokens);
    pages.push(pageData);
  }

  const pagesWithText = pages.filter((p) => p.hasTextLayer).length;
  const totalNonWhitespaceChars = pages.reduce(
    (sum, p) => sum + p.text.replace(/\s+/g, "").length,
    0,
  );
  const isScannedLikely =
    totalPages > 0 && (pagesWithText === 0 || totalNonWhitespaceChars < 20);

  const allBlocks = pages.flatMap((p) => p.blocks);
  const chunks = isScannedLikely
    ? []
    : segmentPdfBlocksIntoChunks(allBlocks, maxChunkChars);

  const stats = computePdfStats(totalPages, pages, allBlocks, chunks);
  const firstHeading = allBlocks.find((b) => b.type === "heading")?.text ?? "";
  const fileName = sanitizePageTitle(options.fileName || "document.pdf");
  const title =
    metadataTitle ||
    firstHeading ||
    fileName.replace(/\.pdf$/i, "") ||
    "Uploaded PDF Document";

  let notice: string | null = null;
  if (isScannedLikely) {
    notice = OCR_NOT_SUPPORTED_MESSAGE;
  } else if (totalPages > pageLimit) {
    notice = `Extracted first ${pageLimit} of ${totalPages} pages in the MVP.`;
  }

  return {
    fileName,
    title,
    sourceUrl: sanitizeHttpUrl(options.sourceUrl),
    sourceType: "pdf",
    pages,
    chunks,
    stats,
    isScannedLikely,
    ocrRequired: isScannedLikely,
    notice,
    extractedAt: new Date().toISOString(),
  };
}

export function normalizeTextItems(
  items: Array<Record<string, unknown>>,
  styles: Record<string, { fontFamily?: string }>,
): PdfTextToken[] {
  const tokens: PdfTextToken[] = [];

  for (const raw of items) {
    if (typeof raw.str !== "string" || !raw.str) continue;
    const transform = Array.isArray(raw.transform) ? raw.transform : null;
    if (!transform || transform.length < 6) continue;

    const scaleX = Number(transform[0]) || 0;
    const skewY = Number(transform[1]) || 0;
    const scaleY = Number(transform[3]) || 0;
    const x = Number(transform[4]) || 0;
    const y = Number(transform[5]) || 0;
    const fontSize =
      Math.hypot(scaleX, skewY) || Math.abs(scaleY) || Number(raw.height) || 12;
    const width = Number(raw.width) || 0;
    const fontName = typeof raw.fontName === "string" ? raw.fontName : "";
    const fontFamily = styles[fontName]?.fontFamily ?? fontName;

    tokens.push({
      str: raw.str,
      x,
      y,
      width,
      fontSize,
      fontFamily,
      hasEOL: Boolean(raw.hasEOL),
    });
  }

  return tokens;
}

export function reconstructPageLines(tokens: PdfTextToken[]): PdfLine[] {
  if (tokens.length === 0) return [];

  // Sort roughly top-to-bottom, left-to-right before clustering into lines.
  const sorted = [...tokens].sort((a, b) => {
    if (Math.abs(a.y - b.y) > 2) return b.y - a.y;
    return a.x - b.x;
  });

  const lineClusters: { y: number; fontSize: number; items: PdfTextToken[] }[] =
    [];

  for (const token of sorted) {
    const match = lineClusters.find(
      (cluster) =>
        Math.abs(cluster.y - token.y) <=
        Math.max(2.5, Math.min(cluster.fontSize, token.fontSize) * 0.45),
    );
    if (match) {
      match.items.push(token);
      match.y =
        (match.y * (match.items.length - 1) + token.y) / match.items.length;
    } else {
      lineClusters.push({
        y: token.y,
        fontSize: token.fontSize,
        items: [token],
      });
    }
  }

  lineClusters.sort((a, b) => b.y - a.y);

  const lines: PdfLine[] = [];
  for (const cluster of lineClusters) {
    const rowItems = cluster.items.sort((a, b) => a.x - b.x);
    let lineText = "";
    let prevEndX: number | null = null;
    let totalWeight = 0;
    let weightedFontSize = 0;
    let monoChars = 0;
    let mathFontChars = 0;

    for (const item of rowItems) {
      const len = item.str.trim().length || 1;
      totalWeight += len;
      weightedFontSize += item.fontSize * len;
      if (MONOSPACE_FONT_RE.test(item.fontFamily)) monoChars += len;
      if (MATH_FONT_RE.test(item.fontFamily)) mathFontChars += len;

      if (prevEndX !== null) {
        const gap = item.x - prevEndX;
        const spaceThreshold = Math.max(1.5, item.fontSize * 0.16);
        const needsSpace =
          gap > spaceThreshold &&
          !lineText.endsWith(" ") &&
          !item.str.startsWith(" ");
        if (needsSpace) {
          lineText += " ";
        }
      }

      lineText += item.str;
      prevEndX =
        item.x +
        (item.width > 0 ? item.width : item.str.length * item.fontSize * 0.45);
    }

    const sanitizedLine = sanitizeExtractedText(lineText, 4000).text;
    if (!sanitizedLine) continue;

    const avgFontSize = totalWeight > 0 ? weightedFontSize / totalWeight : 12;
    const xStart = rowItems[0].x;
    const last = rowItems[rowItems.length - 1];
    const xEnd =
      last.x +
      (last.width > 0 ? last.width : last.str.length * last.fontSize * 0.45);

    lines.push({
      y: cluster.y,
      xStart,
      xEnd,
      fontSize: avgFontSize,
      text: sanitizedLine,
      isMonospace: monoChars >= totalWeight * 0.5,
      hasMathFont: mathFontChars > 0,
    });
  }

  return lines;
}

export function buildPdfPageData(
  pageNumber: number,
  tokens: PdfTextToken[],
): PdfPageData {
  const lines = reconstructPageLines(tokens);
  if (lines.length === 0) {
    return {
      pageNumber,
      blocks: [],
      text: "",
      wordCount: 0,
      charCount: 0,
      containsMath: false,
      containsCode: false,
      hasTextLayer: false,
    };
  }

  const bodyFontSize = estimateBodyFontSize(lines);
  const medianLineStep = estimateMedianLineStep(lines);
  const minLeftMargin = Math.min(...lines.map((l) => l.xStart));
  const blocks: PdfBlock[] = [];
  let blockIndex = 0;

  let currentBuffer: PdfLine[] = [];
  let currentMode: "paragraph" | "code" | null = null;

  const flushBuffer = () => {
    if (currentBuffer.length === 0 || !currentMode) return;

    if (currentMode === "code") {
      const codeText = currentBuffer
        .map((line) => {
          const indentSpaces = Math.max(
            0,
            Math.round((line.xStart - minLeftMargin) / Math.max(4, line.fontSize * 0.5)),
          );
          return `${" ".repeat(Math.min(16, indentSpaces))}${line.text}`;
        })
        .join("\n");

      const { containsMath } = detectCodeAndMath(codeText);
      blockIndex += 1;
      blocks.push({
        id: `p${pageNumber}-b${blockIndex}`,
        pageNumber,
        type: "code",
        text: codeText,
        containsMath,
        containsCode: true,
      });
    } else {
      const joined = joinProseLines(currentBuffer);
      const detected = detectCodeAndMath(joined);
      const hasMathFont = currentBuffer.some((l) => l.hasMathFont);
      const containsMath = detected.containsMath || hasMathFont;
      const isStandaloneMath =
        currentBuffer.length === 1 &&
        (STANDALONE_MATH_LINE_RE.test(joined) ||
          (hasMathFont && joined.length < 180));

      blockIndex += 1;
      blocks.push({
        id: `p${pageNumber}-b${blockIndex}`,
        pageNumber,
        type: isStandaloneMath ? "math" : "paragraph",
        text: joined,
        containsMath,
        containsCode: detected.containsCode,
      });
    }

    currentBuffer = [];
    currentMode = null;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const detected = detectCodeAndMath(line.text);
    const isHeading =
      !line.isMonospace &&
      line.fontSize >= bodyFontSize * 1.18 &&
      line.text.length <= 140 &&
      !/[,;]$/.test(line.text);

    if (isHeading) {
      flushBuffer();
      const level =
        line.fontSize >= bodyFontSize * 1.45
          ? 1
          : line.fontSize >= bodyFontSize * 1.25
            ? 2
            : 3;
      blockIndex += 1;
      blocks.push({
        id: `p${pageNumber}-b${blockIndex}`,
        pageNumber,
        type: "heading",
        level,
        text: line.text,
        containsMath: detected.containsMath || line.hasMathFont,
        containsCode: detected.containsCode,
      });
      continue;
    }

    const lineIsCode = line.isMonospace || detected.containsCode;
    if (lineIsCode) {
      if (currentMode !== "code") {
        flushBuffer();
        currentMode = "code";
      }
      currentBuffer.push(line);
      continue;
    }

    if (currentMode === "code") {
      flushBuffer();
    }

    const prevLine = currentBuffer[currentBuffer.length - 1];
    if (prevLine) {
      const verticalGap = prevLine.y - line.y;
      const largeGap =
        medianLineStep > 0 && verticalGap > medianLineStep * 1.45;
      const prevEndsSentence = /[.!?:]$/.test(prevLine.text);
      const indentedNewPara =
        line.xStart - minLeftMargin > line.fontSize * 1.2 && prevEndsSentence;
      const standaloneMathTransition =
        STANDALONE_MATH_LINE_RE.test(line.text) ||
        STANDALONE_MATH_LINE_RE.test(prevLine.text);

      if (largeGap || indentedNewPara || standaloneMathTransition) {
        flushBuffer();
      }
    }

    currentMode = "paragraph";
    currentBuffer.push(line);
  }

  flushBuffer();

  const text = blocks.map((b) => b.text).join("\n\n");
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const charCount = text.length;

  return {
    pageNumber,
    blocks,
    text,
    wordCount,
    charCount,
    containsMath: blocks.some((b) => b.containsMath),
    containsCode: blocks.some((b) => b.containsCode),
    hasTextLayer: charCount > 0,
  };
}

function joinProseLines(lines: PdfLine[]): string {
  let result = "";
  for (let i = 0; i < lines.length; i += 1) {
    const current = lines[i].text;
    if (i === 0) {
      result = current;
      continue;
    }

    const prevHasMath =
      lines[i - 1].hasMathFont || detectCodeAndMath(lines[i - 1].text).containsMath;
    const currHasMath =
      lines[i].hasMathFont || detectCodeAndMath(current).containsMath;

    // Only unwrap hyphenated prose words; never alter math expressions.
    if (
      !prevHasMath &&
      !currHasMath &&
      /[a-z]{2,}-$/.test(result) &&
      /^[a-z]{2,}/.test(current)
    ) {
      result = `${result.slice(0, -1)}${current}`;
    } else {
      result = `${result} ${current}`;
    }
  }
  return result;
}

function estimateBodyFontSize(lines: PdfLine[]): number {
  const sizes: number[] = [];
  for (const line of lines) {
    const repeats = Math.max(1, Math.min(10, Math.round(line.text.length / 15)));
    for (let i = 0; i < repeats; i += 1) {
      sizes.push(line.fontSize);
    }
  }
  sizes.sort((a, b) => a - b);
  return sizes[Math.floor(sizes.length / 2)] ?? 12;
}

function estimateMedianLineStep(lines: PdfLine[]): number {
  if (lines.length < 2) return 16;
  const gaps: number[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const gap = lines[i - 1].y - lines[i].y;
    if (gap > 2 && gap < 60) {
      gaps.push(gap);
    }
  }
  if (gaps.length === 0) return 16;
  gaps.sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)];
}

export function segmentPdfBlocksIntoChunks(
  blocks: PdfBlock[],
  maxChunkChars: number = 1200,
): PdfChunk[] {
  const chunks: PdfChunk[] = [];
  let buffer: PdfBlock[] = [];
  let chars = 0;
  let currentHeading: string | null = null;
  let activeHeading: string | null = null;

  const flush = () => {
    if (buffer.length === 0) return;
    const text = buffer.map((b) => b.text).join("\n\n");
    const pageNumbers = buffer.map((b) => b.pageNumber);
    chunks.push({
      id: `pdf-chunk-${chunks.length + 1}`,
      index: chunks.length + 1,
      pageStart: Math.min(...pageNumbers),
      pageEnd: Math.max(...pageNumbers),
      heading: currentHeading,
      blocks: buffer,
      text,
      wordCount: text.trim() ? text.trim().split(/\s+/).length : 0,
      charCount: text.length,
      containsMath: buffer.some((b) => b.containsMath),
      containsCode: buffer.some((b) => b.containsCode),
    });
    buffer = [];
    chars = 0;
    currentHeading = activeHeading;
  };

  for (const block of blocks) {
    if (block.type === "heading") {
      activeHeading = block.text;
      if ((block.level ?? 3) <= 2 && buffer.length > 0 && chars >= 250) {
        flush();
      }
      if (!currentHeading) {
        currentHeading = block.text;
      }
    } else if (
      buffer.length > 0 &&
      chars + block.text.length + 2 > maxChunkChars
    ) {
      flush();
    }

    buffer.push(block);
    chars += block.text.length + 2;
  }

  flush();
  return chunks;
}

function computePdfStats(
  totalPages: number,
  pages: PdfPageData[],
  blocks: PdfBlock[],
  chunks: PdfChunk[],
): PdfExtractionStats {
  return {
    totalPages,
    pagesWithText: pages.filter((p) => p.hasTextLayer).length,
    headingCount: blocks.filter((b) => b.type === "heading").length,
    paragraphCount: blocks.filter((b) => b.type === "paragraph").length,
    codeBlockCount: blocks.filter((b) => b.type === "code").length,
    mathBlockCount: blocks.filter((b) => b.type === "math" || b.containsMath)
      .length,
    chunkCount: chunks.length,
    wordCount: chunks.reduce((sum, c) => sum + c.wordCount, 0),
    charCount: chunks.reduce((sum, c) => sum + c.charCount, 0),
  };
}
