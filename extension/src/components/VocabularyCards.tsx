import type { VocabularyTermItem } from "../types/learning";
import { CopyButton } from "./CopyButton";

interface VocabularyCardsProps {
  terms: VocabularyTermItem[];
}

export function VocabularyCards({ terms }: VocabularyCardsProps) {
  return (
    <section className="space-y-3">
      {terms.map((item) => {
        const copyText = `${item.term} (${item.translatedTerm}): ${item.definition}`;
        return (
          <article
            key={item.id}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-200 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-800"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {item.term}
                  </h3>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    {item.partOfSpeech}
                  </span>
                </div>
                <p className="mt-1 inline-block rounded-lg bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                  {item.translatedTerm}
                </p>
              </div>
              <CopyButton text={copyText} compact />
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {item.definition}
            </p>
            <p className="mt-2 border-l-2 border-indigo-300 pl-2.5 text-[11px] italic text-slate-500 dark:border-indigo-700 dark:text-slate-400">
              “{item.exampleSentence}”
            </p>
          </article>
        );
      })}
    </section>
  );
}
