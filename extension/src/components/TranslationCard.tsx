import type { LearningLanguage } from "../types/api";
import type { TranslationSegmentItem } from "../types/learning";
import {
  LANGUAGE_MODE_OPTIONS,
  type PreferredLanguageMode,
} from "../types/storage";
import { CopyButton } from "./CopyButton";

interface TranslationCardProps {
  language: LearningLanguage;
  languageMode?: PreferredLanguageMode;
  segments: TranslationSegmentItem[];
}

const LANGUAGE_LABELS: Record<LearningLanguage, string> = {
  bn: "Bengali · বাংলা",
  hi: "Hindi · हिन्दी",
  en: "English · Bilingual",
};

export function TranslationCard({
  language,
  languageMode,
  segments,
}: TranslationCardProps) {
  const modeMeta = languageMode
    ? LANGUAGE_MODE_OPTIONS.find((item) => item.id === languageMode)
    : undefined;
  const headerLabel = modeMeta?.label ?? LANGUAGE_LABELS[language];
  const fullTranslationText = segments
    .map((seg) =>
      seg.secondaryText
        ? `${seg.translatedText}\n(${seg.secondaryText})`
        : seg.translatedText,
    )
    .join("\n\n");

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            {headerLabel}
          </span>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Side-by-Side Translation
          </h2>
        </div>
        <CopyButton text={fullTranslationText} label="Copy All" />
      </div>

      <div className="mt-3 space-y-3">
        {segments.map((segment) => (
          <article
            key={segment.id}
            className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {segment.sourceText}
              </p>
              <CopyButton text={segment.translatedText} compact />
            </div>
            <p className="mt-2 rounded-lg bg-gradient-to-r from-indigo-50 to-blue-50 px-3 py-2 text-xs font-medium leading-relaxed text-slate-900 dark:from-indigo-950/60 dark:to-blue-950/50 dark:text-slate-100">
              {segment.translatedText}
            </p>
            {segment.secondaryText && (
              <p className="mt-1.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                {segment.secondaryText}
              </p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
