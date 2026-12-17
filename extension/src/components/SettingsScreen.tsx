import { useState } from "react";
import { DifficultySelector } from "./DifficultySelector";
import { LanguageSelector } from "./LanguageSelector";
import {
  deriveDefaultModeForLanguage,
  deriveLanguageFromMode,
} from "../services/preferencesValidation";
import type { DifficultyLevel, LearningLanguage } from "../types/api";
import type { ThemeMode } from "../types/learning";
import {
  LANGUAGE_MODE_OPTIONS,
  MAX_SELECTION_LENGTH_CAP,
  MIN_SELECTION_LENGTH,
  SUBJECT_OPTIONS,
  type LearningHistoryEntry,
  type PreferredLanguageMode,
  type SubjectId,
  type UserPreferences,
} from "../types/storage";

interface SettingsScreenProps {
  preferences: UserPreferences;
  history: LearningHistoryEntry[];
  error: string | null;
  onUpdate: (updates: Partial<UserPreferences>) => Promise<UserPreferences | null>;
  onReset: () => Promise<UserPreferences>;
  onExportJson: () => Promise<string>;
  onClearHistory: () => Promise<void>;
  onClose?: () => void;
}

export function SettingsScreen({
  preferences,
  history,
  error,
  onUpdate,
  onReset,
  onExportJson,
  onClearHistory,
  onClose,
}: SettingsScreenProps) {
  const [notice, setNotice] = useState<string | null>(null);

  const handleLanguageChange = async (language: LearningLanguage) => {
    const languageMode = deriveDefaultModeForLanguage(
      language,
      preferences.languageMode,
    );
    await onUpdate({ language, languageMode });
    setNotice("Language preference saved.");
  };

  const handleLanguageModeChange = async (languageMode: PreferredLanguageMode) => {
    const language = deriveLanguageFromMode(languageMode);
    await onUpdate({ languageMode, language });
    setNotice("Language mode updated.");
  };

  const handleLevelChange = async (difficultyLevel: DifficultyLevel) => {
    await onUpdate({ difficultyLevel });
    setNotice("Learning level updated.");
  };

  const handleToggleSubject = async (subjectId: SubjectId) => {
    const exists = preferences.preferredSubjects.includes(subjectId);
    const next = exists
      ? preferences.preferredSubjects.filter((item) => item !== subjectId)
      : [...preferences.preferredSubjects, subjectId];
    await onUpdate({ preferredSubjects: next });
  };

  const handleToggleHistory = async () => {
    const nextEnabled = !preferences.learningHistoryEnabled;
    await onUpdate({ learningHistoryEnabled: nextEnabled });
    setNotice(
      nextEnabled
        ? "Opt-in learning history enabled (metadata only)."
        : "Learning history disabled and cleared.",
    );
  };

  const handleThemeChange = async (theme: ThemeMode) => {
    await onUpdate({ theme });
  };

  const handleExport = async () => {
    const json = await onExportJson();
    try {
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "lingualearn-preferences.json";
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice("Settings exported as lingualearn-preferences.json.");
    } catch {
      await navigator.clipboard?.writeText(json);
      setNotice("Settings JSON copied to clipboard.");
    }
  };

  const handleReset = async () => {
    await onReset();
    setNotice("All preferences restored to defaults.");
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Learner Preferences
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Synced automatically across Popup &amp; Side Panel via chrome.storage.local
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            Done
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
          {notice}
        </div>
      )}

      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <LanguageSelector
          value={preferences.language}
          onChange={(lang) => void handleLanguageChange(lang)}
        />

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Preferred Language Mode
          </label>
          <div className="mt-1.5 space-y-1.5">
            {LANGUAGE_MODE_OPTIONS.map((mode) => {
              const selected = preferences.languageMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => void handleLanguageModeChange(mode.id)}
                  aria-pressed={selected}
                  className={`flex w-full items-start justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                    selected
                      ? "border-indigo-600 bg-indigo-50/80 dark:border-indigo-500 dark:bg-indigo-950/50"
                      : "border-slate-200 bg-slate-50/50 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-indigo-700"
                  }`}
                >
                  <div>
                    <p
                      className={`text-xs font-semibold ${
                        selected
                          ? "text-indigo-700 dark:text-indigo-300"
                          : "text-slate-800 dark:text-slate-200"
                      }`}
                    >
                      {mode.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {mode.description}
                    </p>
                  </div>
                  <span
                    className={`mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      selected
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                    }`}
                  >
                    {mode.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <DifficultySelector
          value={preferences.difficultyLevel}
          onChange={(lvl) => void handleLevelChange(lvl)}
        />
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Preferred Subjects
          </label>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SUBJECT_OPTIONS.map((subject) => {
              const selected = preferences.preferredSubjects.includes(subject.id);
              return (
                <button
                  key={subject.id}
                  type="button"
                  onClick={() => void handleToggleSubject(subject.id)}
                  aria-pressed={selected}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                    selected
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {subject.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <label
              htmlFor="selection-limit-range"
              className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Max Selection Length
            </label>
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
              {preferences.maxSelectionLength.toLocaleString()} chars
            </span>
          </div>
          <input
            id="selection-limit-range"
            type="range"
            min={MIN_SELECTION_LENGTH}
            max={MAX_SELECTION_LENGTH_CAP}
            step={500}
            value={preferences.maxSelectionLength}
            onChange={(event) =>
              void onUpdate({
                maxSelectionLength: Number(event.target.value),
              })
            }
            className="mt-2 w-full accent-indigo-600"
          />
          <div className="mt-1 flex justify-between text-[10px] text-slate-400">
            <span>{MIN_SELECTION_LENGTH} chars</span>
            <span>{MAX_SELECTION_LENGTH_CAP.toLocaleString()} chars</span>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Theme Preference
          </label>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {(["light", "dark"] as const).map((mode) => {
              const active = preferences.theme === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => void handleThemeChange(mode)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold capitalize transition ${
                    active
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  {mode} Mode
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Opt-in Learning History
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Off by default. Saves lesson titles and counts only—never raw webpage content.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.learningHistoryEnabled}
              onClick={() => void handleToggleHistory()}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                preferences.learningHistoryEnabled
                  ? "bg-indigo-600"
                  : "bg-slate-300 dark:bg-slate-700"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                  preferences.learningHistoryEnabled
                    ? "translate-x-6"
                    : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {preferences.learningHistoryEnabled && (
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Recorded Sessions ({history.length})
                </span>
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void onClearHistory()}
                    className="text-[11px] font-medium text-rose-600 hover:text-rose-700 dark:text-rose-400"
                  >
                    Clear History
                  </button>
                )}
              </div>
              {history.length === 0 ? (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  No sessions recorded yet.
                </p>
              ) : (
                <ul className="mt-1.5 space-y-1">
                  {history.slice(0, 5).map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400"
                    >
                      <span className="truncate pr-2 font-medium text-slate-800 dark:text-slate-200">
                        {entry.title}
                      </span>
                      <span className="shrink-0">{entry.wordCount}w</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => void handleExport()}
          className="flex-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
        >
          Export Settings (JSON)
        </button>
        <button
          type="button"
          onClick={() => void handleReset()}
          className="flex-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
        >
          Reset to Defaults
        </button>
      </div>
    </section>
  );
}
