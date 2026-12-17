import type { ConceptExplanationItem } from "../types/learning";
import { CopyButton } from "./CopyButton";

interface ConceptCardProps {
  concepts: ConceptExplanationItem[];
}

const RELATION_LABEL: Record<
  ConceptExplanationItem["relations"][number]["relation"],
  string
> = {
  prerequisite: "Prereq",
  leads_to: "Leads to",
  part_of: "Part of",
};

export function ConceptCard({ concepts }: ConceptCardProps) {
  return (
    <section className="space-y-3">
      {concepts.map((concept) => {
        const copyText = `${concept.title} (${concept.translatedTitle}): ${concept.summary}`;
        return (
          <article
            key={concept.id}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {concept.title}
                  </h3>
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
                    {Math.round(concept.importanceScore * 100)}% relevance
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  {concept.translatedTitle}
                </p>
              </div>
              <CopyButton text={copyText} compact />
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {concept.summary}
            </p>

            {concept.relations.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {concept.relations.map((rel, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    <span className="text-indigo-600 dark:text-indigo-400">
                      {RELATION_LABEL[rel.relation]}:
                    </span>
                    {rel.label}
                  </span>
                ))}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
