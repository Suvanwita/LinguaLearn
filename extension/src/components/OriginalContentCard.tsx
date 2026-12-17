import type { SourceType } from "../types/api";
import { CopyButton } from "./CopyButton";

interface OriginalContentCardProps {
  title: string;
  text: string;
  sourceType: SourceType;
  onChangeText?: (nextText: string) => void;
  onCaptureTab?: () => void;
  onSpeak?: () => void;
}

export function OriginalContentCard({
  title,
  text,
  sourceType,
  onChangeText,
  onCaptureTab,
  onSpeak,
}: OriginalContentCardProps) {
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {sourceType}
            </span>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              {wordCount} words
            </span>
          </div>
          <h2 className="mt-1 truncate text-xs font-bold text-slate-900 dark:text-white">
            {title || "Original English Content"}
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          {onSpeak && (
            <button
              type="button"
              onClick={onSpeak}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-indigo-300"
            >
              Listen
            </button>
          )}
          {onCaptureTab && (
            <button
              type="button"
              onClick={onCaptureTab}
              className="rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
            >
              Capture Tab
            </button>
          )}
          <CopyButton text={text} compact />
        </div>
      </div>

      {onChangeText ? (
        <textarea
          aria-label="Original English content"
          rows={3}
          value={text}
          onChange={(event) => onChangeText(event.target.value)}
          placeholder="Select text on a webpage or paste English study material..."
          className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs leading-relaxed text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:focus:bg-slate-950"
        />
      ) : (
        <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:bg-slate-950/60 dark:text-slate-300">
          {text}
        </p>
      )}
    </section>
  );
}
