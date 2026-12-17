import { useCallback, useEffect, useState } from "react";
import { DifficultySelector } from "../components/DifficultySelector";
import { ErrorState } from "../components/ErrorState";
import { Header } from "../components/Header";
import { LanguageSelector } from "../components/LanguageSelector";
import { SettingsScreen } from "../components/SettingsScreen";
import { usePreferences } from "../hooks/usePreferences";
import { fetchHealth } from "../services/apiClient";
import {
  getActiveTab,
  isExtensionContext,
  openExtensionSidePanel,
  sendRuntimeMessage,
} from "../services/messaging";
import { deriveDefaultModeForLanguage } from "../services/preferencesValidation";
import type { DifficultyLevel, LearningLanguage } from "../types/api";
import type { LearningSession } from "../types/storage";

export default function PopupApp() {
  const {
    preferences,
    history,
    error: preferencesError,
    updatePreferences,
    toggleTheme,
    resetAllPreferences,
    clearHistory,
    exportSettingsJson,
  } = usePreferences();

  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [starting, setStarting] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const checkBackend = useCallback(async () => {
    setCheckingHealth(true);
    try {
      await fetchHealth();
      setApiOnline(true);
    } catch {
      setApiOnline(false);
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    void checkBackend();
  }, [checkBackend]);

  const handleLanguageChange = async (next: LearningLanguage) => {
    const languageMode = deriveDefaultModeForLanguage(
      next,
      preferences.languageMode,
    );
    await updatePreferences({ language: next, languageMode });
  };

  const handleDifficultyChange = async (next: DifficultyLevel) => {
    await updatePreferences({ difficultyLevel: next });
  };

  const handleOpenSidePanel = async () => {
    setErrorMessage(null);
    setStatusMessage(null);

    if (!isExtensionContext()) {
      setStatusMessage("Dev preview: open /sidepanel.html to inspect the side panel.");
      return;
    }

    const result = await openExtensionSidePanel();
    if (!result.ok) {
      setErrorMessage(result.error ?? "Unable to open Chrome side panel.");
    }
  };

  const handleStartLearning = async () => {
    setStarting(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      if (isExtensionContext()) {
        const activeTab = await getActiveTab();
        if (activeTab?.windowId !== undefined) {
          await openExtensionSidePanel(activeTab.windowId);
        }

        const response = await sendRuntimeMessage<LearningSession>({
          type: "START_LEARNING_SESSION",
          payload: {
            tabId: activeTab?.id,
            pageTitle: activeTab?.title ?? "",
            sourceUrl: activeTab?.url ?? "",
            language: preferences.language,
            languageMode: preferences.languageMode,
            difficultyLevel: preferences.difficultyLevel,
          },
        });

        if (!response.ok) {
          setErrorMessage(response.error ?? "Could not start learning session.");
        } else {
          setStatusMessage("Side panel opened with your synced preferences.");
        }
      } else {
        setStatusMessage(
          "Preferences saved. Load the unpacked extension in Chrome or open /sidepanel.html.",
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to start learning session.",
      );
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="w-[380px] bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Header
        subtitle="Understand English lessons faster"
        language={preferences.language}
        languageMode={preferences.languageMode}
        theme={preferences.theme}
        onToggleTheme={toggleTheme}
        apiOnline={apiOnline}
        checkingHealth={checkingHealth}
        onRefreshHealth={() => void checkBackend()}
        settingsOpen={settingsOpen}
        onToggleSettings={() => setSettingsOpen((prev) => !prev)}
      />

      <main className="space-y-4 p-4">
        {settingsOpen ? (
          <SettingsScreen
            preferences={preferences}
            history={history}
            error={preferencesError}
            onUpdate={updatePreferences}
            onReset={resetAllPreferences}
            onExportJson={exportSettingsJson}
            onClearHistory={clearHistory}
            onClose={() => setSettingsOpen(false)}
          />
        ) : (
          <>
            <section className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <LanguageSelector
                value={preferences.language}
                onChange={(next) => void handleLanguageChange(next)}
              />

              <DifficultySelector
                value={preferences.difficultyLevel}
                onChange={(next) => void handleDifficultyChange(next)}
              />

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => void handleStartLearning()}
                  className="w-full rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-indigo-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-500/25 transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {starting ? "Starting Session..." : "Start Learning"}
                </button>

                <button
                  type="button"
                  onClick={() => void handleOpenSidePanel()}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-500"
                >
                  Open Side Panel
                </button>
              </div>
            </section>

            {errorMessage && (
              <ErrorState
                title="Action needed"
                message={errorMessage}
                onRetry={() => void handleStartLearning()}
              />
            )}

            {statusMessage && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-200">
                {statusMessage}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
