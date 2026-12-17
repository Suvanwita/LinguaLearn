import type { LearningLanguage } from "../types/api";
import type { ThemeMode } from "../types/learning";
import {
  LANGUAGE_MODE_OPTIONS,
  type PreferredLanguageMode,
} from "../types/storage";
import { StatusBadge } from "./StatusBadge";

interface HeaderProps {
  title?: string;
  subtitle?: string;
  language: LearningLanguage;
  languageMode?: PreferredLanguageMode;
  theme: ThemeMode;
  onToggleTheme: () => void;
  apiOnline?: boolean | null;
  checkingHealth?: boolean;
  onRefreshHealth?: () => void;
  settingsOpen?: boolean;
  onToggleSettings?: () => void;
}

const LANGUAGE_BADGE_MAP: Record<LearningLanguage, string> = {
  bn: "Bengali · বাংলা",
  hi: "Hindi · हिन्दी",
  en: "English · Bilingual",
};

export function Header({
  title = "LinguaLearn",
  subtitle = "AI Study Companion",
  language,
  languageMode,
  theme,
  onToggleTheme,
  apiOnline = null,
  checkingHealth = false,
  onRefreshHealth,
  settingsOpen = false,
  onToggleSettings,
}: HeaderProps) {
  const modeInfo = languageMode
    ? LANGUAGE_MODE_OPTIONS.find((item) => item.id === languageMode)
    : undefined;
  const badgeLabel = modeInfo?.shortLabel ?? LANGUAGE_BADGE_MAP[language];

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
                className="hidden rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300 sm:inline-flex"
                title="Active language mode"
              >
                {badgeLabel}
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

          {onToggleSettings && (
            <button
              type="button"
              onClick={onToggleSettings}
              aria-pressed={settingsOpen}
              aria-label="Toggle learner settings"
              title="Preferences & Settings"
              className={`flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                settingsOpen
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-indigo-300"
              }`}
            >
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </button>
          )}
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between sm:hidden">
        <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300">
          Mode: {badgeLabel}
        </span>
      </div>
    </header>
  );
}
