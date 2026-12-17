import type { LearningLanguage } from "../types/api";

interface LanguageSelectorProps {
  value: LearningLanguage;
  onChange: (language: LearningLanguage) => void;
}

const LANGUAGE_OPTIONS: {
  value: LearningLanguage;
  label: string;
  nativeHint: string;
}[] = [
  { value: "bn", label: "Bengali", nativeHint: "বাংলা" },
  { value: "hi", label: "Hindi", nativeHint: "हिन्दी" },
  { value: "en", label: "English", nativeHint: "Bilingual" },
];

export function LanguageSelector({ value, onChange }: LanguageSelectorProps) {
  return (
    <div>
      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Language Mode
      </label>
      <div className="mt-1.5 grid grid-cols-3 gap-2">
        {LANGUAGE_OPTIONS.map((option) => {
          const selected = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              aria-pressed={selected}
              className={`flex flex-col items-center rounded-xl border px-2 py-2 text-center transition ${
                selected
                  ? "border-indigo-600 bg-gradient-to-br from-indigo-600 to-blue-600 text-white shadow-sm shadow-indigo-500/20"
                  : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-indigo-500 dark:hover:bg-slate-800"
              }`}
            >
              <span className="text-xs font-semibold">{option.label}</span>
              <span
                className={`text-[10px] ${
                  selected
                    ? "text-indigo-100"
                    : "text-slate-400 dark:text-slate-400"
                }`}
              >
                {option.nativeHint}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
