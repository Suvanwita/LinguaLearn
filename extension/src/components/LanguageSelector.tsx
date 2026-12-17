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
      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        Target Language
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
                  ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40"
              }`}
            >
              <span className="text-xs font-semibold">{option.label}</span>
              <span
                className={`text-[10px] ${
                  selected ? "text-indigo-100" : "text-slate-400"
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
