import type { SourceType } from "../types/api";
import { DEFAULT_MAX_SELECTION_LENGTH } from "../types/storage";
import { CopyButton } from "./CopyButton";

interface OriginalContentCardProps {
  title: string;
  text: string;
  sourceType: SourceType;
  containsCode?: boolean;
  containsMath?: boolean;
  truncated?: boolean;
  maxLength?: number;
  isLoading?: boolean;
  onChangeText?: (nextText: string) => void;
  onCaptureTab?: () => void;
  onSpeak?: () => void;
}

export function OriginalContentCard({
  title,
  text,
  sourceType,
  containsCode = false,
  containsMath = false,
  truncated = false,
  maxLength = DEFAULT_MAX_SELECTION_LENGTH,
  isLoading = false,
  onChangeText,
  onCaptureTab,
  onSpeak,
}: OriginalContentCardProps) {
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const preserveMonospace = containsCode || containsMath;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {sourceType}
            </span>
            {containsCode && (
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                Code
              </span>
            )}
            {containsMath && (
              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
                Math
              </span>
            )}
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              {wordCount} words · {text.length}/{maxLength} chars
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
              disabled={!text.trim()}
              onClick={onSpeak}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-indigo-300"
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
              Capture Selection
            </button>
          )}
          <CopyButton text={text} compact />
        </div>
      </div>

      {truncated && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          Selection exceeded {maxLength} characters and was trimmed safely. You can adjust this limit in Settings.
        </p>
      )}

      {isLoading ? (
        <div
          className="mt-3 animate-pulse space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50"
          role="status"
          aria-label="Extracting selected text"
        >
          <div className="h-3 w-full rounded-full bg-slate-200 dark:bg-slate-700" />
          <div className="h-3 w-5/6 rounded-full bg-slate-200 dark:bg-slate-700" />
        </div>
      ) : onChangeText ? (
        <textarea
          aria-label="Original English content"
          rows={preserveMonospace ? 5 : 3}
          value={text}
          onChange={(event) => onChangeText(event.target.value)}
          placeholder="Highlight text on any webpage and click 'Understand with LinguaLearn', or paste study text here..."
          className={`mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs leading-relaxed text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:focus:bg-slate-950 ${
            preserveMonospace ? "font-mono text-[11px]" : ""
          }`}
        />
      ) : (
        <p
          className={`mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:bg-slate-950/60 dark:text-slate-300 ${
            preserveMonospace ? "font-mono text-[11px]" : ""
          }`}
        >
          {text}
        </p>
      )}
    </section>
  );
}
