import { useEffect, useState } from "react";
import type { QuizQuestionItem } from "../types/learning";

interface QuizComponentProps {
  questions: QuizQuestionItem[];
}

export function QuizComponent({ questions }: QuizComponentProps) {
  const [answers, setAnswers] = useState<Record<string, number>>({});

  useEffect(() => {
    setAnswers({});
  }, [questions]);

  const answeredCount = Object.keys(answers).length;
  const correctCount = questions.reduce((score, q) => {
    return answers[q.id] === q.correctIndex ? score + 1 : score;
  }, 0);

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50 to-blue-50 px-4 py-2.5 text-xs dark:border-indigo-900/60 dark:from-indigo-950/60 dark:to-blue-950/50">
        <div>
          <span className="font-bold text-indigo-950 dark:text-white">
            Quick Check
          </span>
          <span className="ml-2 text-indigo-700 dark:text-indigo-300">
            {answeredCount}/{questions.length} answered · {correctCount} correct
          </span>
        </div>
        {answeredCount > 0 && (
          <button
            type="button"
            onClick={() => setAnswers({})}
            className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 shadow-sm transition hover:bg-indigo-100 dark:bg-slate-800 dark:text-indigo-300 dark:hover:bg-slate-700"
          >
            Reset
          </button>
        )}
      </div>

      {questions.map((question, qIndex) => {
        const chosenIndex = answers[question.id];
        const hasAnswered = chosenIndex !== undefined;

        return (
          <article
            key={question.id}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <p className="text-xs font-semibold leading-relaxed text-slate-900 dark:text-white">
              {qIndex + 1}. {question.prompt}
            </p>

            <div className="mt-3 space-y-1.5">
              {question.options.map((option, optIndex) => {
                const isSelected = chosenIndex === optIndex;
                const isCorrectOption = optIndex === question.correctIndex;

                let optionClass =
                  "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:border-indigo-500";
                if (hasAnswered && isCorrectOption) {
                  optionClass =
                    "border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200";
                } else if (hasAnswered && isSelected && !isCorrectOption) {
                  optionClass =
                    "border-rose-400 bg-rose-50 text-rose-900 dark:border-rose-600 dark:bg-rose-950/60 dark:text-rose-200";
                }

                return (
                  <button
                    key={optIndex}
                    type="button"
                    onClick={() =>
                      setAnswers((prev) => ({
                        ...prev,
                        [question.id]: optIndex,
                      }))
                    }
                    className={`w-full rounded-xl border px-3 py-2 text-left text-xs transition ${optionClass}`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>

            {hasAnswered && (
              <p className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-950/70 dark:text-slate-300">
                {question.explanation}
              </p>
            )}
          </article>
        );
      })}
    </section>
  );
}
