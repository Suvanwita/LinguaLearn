import type { DifficultyLevel } from "../types/api";

interface DifficultySelectorProps {
  value: DifficultyLevel;
  onChange: (level: DifficultyLevel) => void;
}

const LEVEL_OPTIONS: { value: DifficultyLevel; label: string; hint: string }[] = [
  { value: "beginner", label: "Beginner", hint: "Simple" },
  { value: "intermediate", label: "Intermediate", hint: "Balanced" },
  { value: "advanced", label: "Advanced", hint: "Academic" },
];

export function DifficultySelector({
  value,
  onChange,
}: DifficultySelectorProps) {
  return (
    <div>
      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Learning Level
      </label>
      <div className="mt-1.5 grid grid-cols-3 gap-2">
        {LEVEL_OPTIONS.map((option) => {
          const selected = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              aria-pressed={selected}
              className={`flex flex-col items-center rounded-xl border px-2 py-2 text-center transition ${
                selected
                  ? "border-blue-600 bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-500/20"
                  : "border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-slate-800"
              }`}
            >
              <span className="text-xs font-semibold">{option.label}</span>
              <span
                className={`text-[10px] ${
                  selected
                    ? "text-blue-100"
                    : "text-slate-400 dark:text-slate-400"
                }`}
              >
                {option.hint}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
