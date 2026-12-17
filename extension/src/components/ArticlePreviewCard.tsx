import { useState } from "react";
import type {
  ArticleBlock,
  ExtractedArticlePayload,
} from "../types/article";
import { CopyButton } from "./CopyButton";

interface ArticlePreviewCardProps {
  article: ExtractedArticlePayload;
  selectedChunkIndex: number;
  onSelectChunk: (index: number) => void;
  onDismiss: () => void;
}

export function ArticlePreviewCard({
  article,
  selectedChunkIndex,
  onSelectChunk,
  onDismiss,
}: ArticlePreviewCardProps) {
  const [expanded, setExpanded] = useState(true);
  const activeChunk =
    article.chunks[selectedChunkIndex] ?? article.chunks[0] ?? null;

  return (
    <section className="rounded-2xl border border-indigo-200/80 bg-white p-4 shadow-sm dark:border-indigo-900/60 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
              {article.usedReadability ? "Readability" : "DOM Extractor"}
            </span>
            {article.siteName && (
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {article.siteName}
              </span>
            )}
          </div>
          <h2 className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-white">
            {article.title}
          </h2>
          {article.byline && (
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              By {article.byline}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {activeChunk && (
            <CopyButton text={activeChunk.text} label="Copy Chunk" compact />
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            {expanded ? "Hide" : "Preview"}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss article preview"
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-500 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
          >
            Close
          </button>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
        <span className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
          {article.stats.chunkCount} chunks
        </span>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
          {article.stats.headingCount} headings
        </span>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
          {article.stats.paragraphCount} paragraphs
        </span>
        {article.stats.listCount > 0 && (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
            {article.stats.listCount} lists
          </span>
        )}
        {article.stats.codeBlockCount > 0 && (
          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
            {article.stats.codeBlockCount} code
          </span>
        )}
        {article.stats.mathExpressionCount > 0 && (
          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
            {article.stats.mathExpressionCount} math
          </span>
        )}
      </div>

      {article.chunks.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {article.chunks.map((chunk, idx) => {
            const active = idx === selectedChunkIndex;
            return (
              <button
                key={chunk.id}
                type="button"
                onClick={() => onSelectChunk(idx)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  active
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                Chunk {chunk.index}
              </button>
            );
          })}
        </div>
      )}

      {expanded && activeChunk && (
        <div className="mt-3 max-h-64 space-y-2.5 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60">
          {activeChunk.blocks.map((block) => renderBlockPreview(block))}
        </div>
      )}
    </section>
  );
}

function renderBlockPreview(block: ArticleBlock) {
  switch (block.type) {
    case "heading":
      return (
        <h3
          key={block.id}
          className="font-bold text-slate-900 dark:text-white"
        >
          {block.text}
        </h3>
      );
    case "paragraph":
      return (
        <p
          key={block.id}
          className="leading-relaxed text-slate-700 dark:text-slate-300"
        >
          {block.text}
        </p>
      );
    case "list":
      return block.ordered ? (
        <ol
          key={block.id}
          className="list-decimal space-y-1 pl-5 text-slate-700 dark:text-slate-300"
        >
          {block.items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ol>
      ) : (
        <ul
          key={block.id}
          className="list-disc space-y-1 pl-5 text-slate-700 dark:text-slate-300"
        >
          {block.items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      );
    case "code":
      return (
        <div
          key={block.id}
          className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-900 p-2.5 text-[11px] text-slate-100 dark:border-slate-700"
        >
          {block.language && (
            <div className="mb-1 text-[10px] font-semibold uppercase text-indigo-300">
              {block.language}
            </div>
          )}
          <pre className="whitespace-pre font-mono leading-relaxed">
            <code>{block.code}</code>
          </pre>
        </div>
      );
    case "math":
      return (
        <div
          key={block.id}
          className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 font-mono text-[11px] text-blue-950 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200"
        >
          {block.expression}
        </div>
      );
  }
}
