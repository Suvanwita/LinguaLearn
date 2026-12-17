import type { LearningLanguage } from "../types/api";
import type { ThemeMode } from "../types/learning";
import { StatusBadge } from "./StatusBadge";

interface HeaderProps {
  title?: string;
  subtitle?: string;
  language: LearningLanguage;
  theme: ThemeMode;
  onToggleTheme: () => void;
  apiOnline?: boolean | null;
  checkingHealth?: boolean;
  onRefreshHealth?: () => void;
}

const LANGUAGE_BADGE_MAP: Record<
  LearningLanguage,
  { label: string; tone: string }
> = {
  bn: {
    label: "Bengali · বাংলা",
    tone: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800",
  },
  hi: {
    label: "Hindi · हिन्दी",
    tone: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800",
  },
  en: {
    label: "English · Bilingual",
    tone: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800",
  },
};

export function Header({
  title = "LinguaLearn",
  subtitle = "AI Study Companion",
  language,
  theme,
  onToggleTheme,
  apiOnline = null,
  checkingHealth = false,
  onRefreshHealth,
}: HeaderProps) {
  const modeMeta = LANGUAGE_BADGE_MAP[language];

  return (
    <header className="border-b border-slate-200/80 bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-blue-600 to-indigo-500 text-white shadow-sm shadow-indigo-500/20">
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
              />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                {title}
              </h1>
              <span
                className={`hidden rounded-full border px-2 py-0.5 text-[10px] font-semibold sm:inline-flex ${modeMeta.tone}`}
                title="Active language mode"
              >
                {modeMeta.label}
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onRefreshHealth && (
            <StatusBadge
              online={apiOnline}
              checking={checkingHealth}
              onRefresh={onRefreshHealth}
            />
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
            }
            title={theme === "dark" ? "Light mode" : "Dark mode"}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-indigo-300"
          >
            {theme === "dark" ? (
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              >
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41" />
              </svg>
            ) : (
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
              </svg>
            )}
          </button>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between sm:hidden">
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${modeMeta.tone}`}
        >
          Mode: {modeMeta.label}
        </span>
      </div>
    </header>
  );
}
