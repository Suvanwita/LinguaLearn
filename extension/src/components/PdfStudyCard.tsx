import { useRef, useState, type ChangeEvent } from "react";
import type { ExtractedPdfDocument, PdfBlock } from "../types/pdf";
import { CopyButton } from "./CopyButton";

interface PdfStudyCardProps {
  pdfDocument: ExtractedPdfDocument | null;
  selectedPageNumber: number;
  selectedBlockId: string | null;
  pdfDetectedInTab: boolean;
  onUploadPdf: (file: File) => Promise<void>;
  onExtractTabPdf: () => Promise<void>;
  onSelectPage: (pageNumber: number) => void;
  onSelectBlock: (block: PdfBlock) => void;
  onSelectChunk: (chunkIndex: number) => void;
  onDismissPdf: () => void;
}

export function PdfStudyCard({
  pdfDocument,
  selectedPageNumber,
  selectedBlockId,
  pdfDetectedInTab,
  onUploadPdf,
  onExtractTabPdf,
  onSelectPage,
  onSelectBlock,
  onSelectChunk,
  onDismissPdf,
}: PdfStudyCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [viewMode, setViewMode] = useState<"pages" | "chunks">("pages");

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void onUploadPdf(file);
    }
    event.target.value = "";
  };

  const activePage =
    pdfDocument?.pages.find((p) => p.pageNumber === selectedPageNumber) ??
    pdfDocument?.pages[0] ??
    null;

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            PDF Study Support (PDF.js)
          </span>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {pdfDocument ? pdfDocument.title : "Upload or Detect a PDF"}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:bg-indigo-950/70 dark:text-indigo-300"
          >
            Upload PDF
          </button>
          <button
            type="button"
            onClick={() => void onExtractTabPdf()}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              pdfDetectedInTab
                ? "border-blue-500 bg-blue-600 text-white hover:bg-blue-700"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            }`}
          >
            {pdfDetectedInTab ? "Extract Tab PDF" : "Detect Tab PDF"}
          </button>
          {pdfDocument && (
            <button
              type="button"
              onClick={onDismissPdf}
              className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-500 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {!pdfDocument && (
        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
          Upload a textbook or paper PDF, or click <strong>Detect Tab PDF</strong> when viewing an open PDF in Chrome. Page numbers, math notation, and code blocks are preserved.
        </p>
      )}

      {pdfDocument?.ocrRequired && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-200"
        >
          <p className="font-semibold">Scanned PDF Detected (OCR Required)</p>
          <p className="mt-1 leading-relaxed">{pdfDocument.notice}</p>
        </div>
      )}

      {pdfDocument && !pdfDocument.ocrRequired && (
        <div className="mt-3 space-y-3">
          {pdfDocument.notice && (
            <p className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {pdfDocument.notice}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
              <span className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                {pdfDocument.stats.totalPages} pages
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                {pdfDocument.stats.paragraphCount} paragraphs
              </span>
              {pdfDocument.stats.mathBlockCount > 0 && (
                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
                  {pdfDocument.stats.mathBlockCount} math
                </span>
              )}
              {pdfDocument.stats.codeBlockCount > 0 && (
                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                  {pdfDocument.stats.codeBlockCount} code
                </span>
              )}
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setViewMode("pages")}
                className={`rounded-md px-2 py-0.5 font-semibold ${
                  viewMode === "pages"
                    ? "bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-300"
                    : "text-slate-500"
                }`}
              >
                By Page
              </button>
              <button
                type="button"
                onClick={() => setViewMode("chunks")}
                className={`rounded-md px-2 py-0.5 font-semibold ${
                  viewMode === "chunks"
                    ? "bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-300"
                    : "text-slate-500"
                }`}
              >
                Chunks ({pdfDocument.chunks.length})
              </button>
            </div>
          </div>

          {viewMode === "pages" && (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {pdfDocument.pages.map((page) => {
                  const active = page.pageNumber === activePage?.pageNumber;
                  return (
                    <button
                      key={page.pageNumber}
                      type="button"
                      onClick={() => onSelectPage(page.pageNumber)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                        active
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      Page {page.pageNumber}
                    </button>
                  );
                })}
              </div>

              {activePage && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      Page {activePage.pageNumber} · {activePage.blocks.length}{" "}
                      sections · click any paragraph to study
                    </span>
                    {activePage.text && (
                      <CopyButton text={activePage.text} label="Copy Page" compact />
                    )}
                  </div>

                  {activePage.blocks.length === 0 ? (
                    <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500 dark:bg-slate-950/60 dark:text-slate-400">
                      No selectable text found on page {activePage.pageNumber}.
                    </p>
                  ) : (
                    <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                      {activePage.blocks.map((block) => {
                        const selected = block.id === selectedBlockId;
                        return (
                          <button
                            key={block.id}
                            type="button"
                            onClick={() => onSelectBlock(block)}
                            className={`w-full rounded-xl border p-2.5 text-left text-xs transition ${
                              selected
                                ? "border-indigo-500 bg-indigo-50/70 dark:border-indigo-500 dark:bg-indigo-950/40"
                                : "border-slate-200 bg-slate-50/70 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-950/50"
                            }`}
                          >
                            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide">
                              <span className="text-slate-500 dark:text-slate-400">
                                p.{block.pageNumber} · {block.type}
                              </span>
                              {block.containsMath && (
                                <span className="rounded bg-blue-100 px-1.5 py-0.2 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                                  Math
                                </span>
                              )}
                              {block.containsCode && (
                                <span className="rounded bg-indigo-100 px-1.5 py-0.2 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                                  Code
                                </span>
                              )}
                            </div>
                            <p
                              className={`line-clamp-3 whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-200 ${
                                block.containsCode || block.type === "math"
                                  ? "font-mono text-[11px]"
                                  : ""
                              }`}
                            >
                              {block.text}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {viewMode === "chunks" && (
            <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
              {pdfDocument.chunks.map((chunk, idx) => (
                <button
                  key={chunk.id}
                  type="button"
                  onClick={() => onSelectChunk(idx)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-left text-xs transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div className="flex items-center justify-between text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                    <span>
                      Chunk {chunk.index} (pp. {chunk.pageStart}–{chunk.pageEnd})
                    </span>
                    <span className="text-slate-400">{chunk.wordCount}w</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-slate-700 dark:text-slate-300">
                    {chunk.text}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
