import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { ExtractedPdfDocument } from "../types/pdf";
import {
  extractPdfFromBytes,
  isPdfSignature,
  isPdfUrl,
  type PdfExtractOptions,
} from "./pdfExtractor";

const MAX_PDF_FILE_BYTES = 20 * 1024 * 1024; // 20 MB safety cap

export async function extractPdfFromFile(
  file: File,
  options: Omit<PdfExtractOptions, "fileName" | "workerSrc"> = {},
): Promise<ExtractedPdfDocument> {
  if (file.size === 0) {
    throw new Error("The selected PDF file is empty.");
  }
  if (file.size > MAX_PDF_FILE_BYTES) {
    throw new Error("PDF exceeds the 20 MB MVP file size limit.");
  }
  if (
    file.type &&
    file.type !== "application/pdf" &&
    !file.name.toLowerCase().endsWith(".pdf")
  ) {
    throw new Error("Please upload a valid .pdf document.");
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (!isPdfSignature(bytes)) {
    throw new Error("Invalid PDF file: missing %PDF- header.");
  }

  return extractPdfFromBytes(bytes, {
    ...options,
    fileName: file.name,
    workerSrc: pdfWorkerUrl,
  });
}

export async function extractPdfFromAccessibleUrl(
  url: string,
  options: Omit<PdfExtractOptions, "sourceUrl" | "workerSrc"> = {},
): Promise<ExtractedPdfDocument> {
  if (!isPdfUrl(url)) {
    throw new Error("Active tab URL is not a recognized HTTP(S) PDF document.");
  }

  // Respect authentication/access restrictions: omit credentials and never bypass gates.
  const response = await fetch(url, { credentials: "omit" });
  if (!response.ok) {
    throw new Error(
      `Cannot access PDF directly (HTTP ${response.status}). Download and upload the PDF file instead.`,
    );
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (
    contentType &&
    !contentType.toLowerCase().includes("pdf") &&
    !contentType.toLowerCase().includes("octet-stream")
  ) {
    throw new Error("URL did not return a PDF document.");
  }

  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > MAX_PDF_FILE_BYTES) {
    throw new Error("Remote PDF exceeds the 20 MB MVP size limit.");
  }

  const bytes = new Uint8Array(buffer);
  const fileName = url.split("/").pop()?.split("?")[0] || "document.pdf";

  return extractPdfFromBytes(bytes, {
    ...options,
    fileName,
    sourceUrl: url,
    workerSrc: pdfWorkerUrl,
  });
}
