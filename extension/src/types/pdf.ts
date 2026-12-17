export type PdfBlockType = "heading" | "paragraph" | "code" | "math";

export interface PdfBlock {
  id: string;
  pageNumber: number;
  type: PdfBlockType;
  level?: number;
  text: string;
  containsMath: boolean;
  containsCode: boolean;
}

export interface PdfPageData {
  pageNumber: number;
  blocks: PdfBlock[];
  text: string;
  wordCount: number;
  charCount: number;
  containsMath: boolean;
  containsCode: boolean;
  hasTextLayer: boolean;
}

export interface PdfChunk {
  id: string;
  index: number;
  pageStart: number;
  pageEnd: number;
  heading: string | null;
  blocks: PdfBlock[];
  text: string;
  wordCount: number;
  charCount: number;
  containsMath: boolean;
  containsCode: boolean;
}

export interface PdfExtractionStats {
  totalPages: number;
  pagesWithText: number;
  headingCount: number;
  paragraphCount: number;
  codeBlockCount: number;
  mathBlockCount: number;
  chunkCount: number;
  wordCount: number;
  charCount: number;
}

export interface ExtractedPdfDocument {
  fileName: string;
  title: string;
  sourceUrl: string;
  sourceType: "pdf";
  pages: PdfPageData[];
  chunks: PdfChunk[];
  stats: PdfExtractionStats;
  isScannedLikely: boolean;
  ocrRequired: boolean;
  notice: string | null;
  extractedAt: string;
}

export interface PdfDetectionResult {
  isPdf: boolean;
  url: string;
  title: string;
  reason: "content_type" | "file_extension" | "embed_viewer" | "not_pdf";
}
