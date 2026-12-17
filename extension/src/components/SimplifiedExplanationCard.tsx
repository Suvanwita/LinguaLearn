import type { DifficultyLevel } from "../types/api";
import { CopyButton } from "./CopyButton";

interface SimplifiedExplanationCardProps {
  difficultyLevel: DifficultyLevel;
  summary: string;
  keyTakeaways: string[];
  analogyNote?: string;
}

export function SimplifiedExplanationCard({
  difficultyLevel,
  summary,
  keyTakeaways,
  analogyNote,
}: SimplifiedExplanationCardProps) {
  const copyPayload = [
    summary,
    "",
    "Key Takeaways:",
    ...keyTakeaways.map((item, idx) => `${idx + 1}. ${item}`),
    ...(analogyNote ? ["", `Analogy: ${analogyNote}`] : []),
  ].join("\n");

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
        <div>
          <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
            {difficultyLevel} level
          </span>
          <h2 className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
            Simplified Explanation
          </h2>
        </div>
        <CopyButton text={copyPayload} label="Copy" />
      </div>

      <p className="mt-3 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
        {summary}
      </p>

      <div className="mt-4">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Key Takeaways
        </h3>
        <ul className="mt-2 space-y-1.5">
          {keyTakeaways.map((point, index) => (
            <li
              key={index}
              className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:bg-slate-950/60 dark:text-slate-300"
            >
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                {index + 1}
              </span>
              <span className="leading-relaxed">{point}</span>
            </li>
          ))}
        </ul>
      </div>

      {analogyNote && (
        <div className="mt-4 rounded-xl border border-indigo-100 bg-gradient-to-r from-indigo-50/80 to-blue-50/80 p-3 text-xs text-indigo-950 dark:border-indigo-900/60 dark:from-indigo-950/50 dark:to-blue-950/40 dark:text-indigo-100">
          <span className="font-semibold text-indigo-700 dark:text-indigo-300">
            Mental Model:{" "}
          </span>
          {analogyNote}
        </div>
      )}
    </section>
  );
}
