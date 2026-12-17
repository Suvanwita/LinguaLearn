import { useCallback, useEffect, useState } from "react";
import { DifficultySelector } from "../components/DifficultySelector";
import { LanguageSelector } from "../components/LanguageSelector";
import { StatusBadge } from "../components/StatusBadge";
import { fetchHealth, getApiBaseUrl, runLearningPipeline } from "../services/apiClient";
import {
  getActiveTab,
  isExtensionContext,
  openExtensionSidePanel,
  sendRuntimeMessage,
} from "../services/messaging";
import {
  getActiveSession,
  getPreferences,
  saveActiveSession,
  savePreferences,
} from "../services/storage";
import type { DifficultyLevel, LearningLanguage } from "../types/api";
import type { LearningSession } from "../types/storage";

export default function PopupApp() {
  const [language, setLanguage] = useState<LearningLanguage>("bn");
  const [difficultyLevel, setDifficultyLevel] =
    useState<DifficultyLevel>("beginner");
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [starting, setStarting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [session, setSession] = useState<LearningSession | null>(null);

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
    void getPreferences().then((prefs) => {
      setLanguage(prefs.language);
      setDifficultyLevel(prefs.difficultyLevel);
    });
    void getActiveSession().then((existing) => setSession(existing));
  }, [checkBackend]);

  const handleLanguageChange = async (next: LearningLanguage) => {
    setLanguage(next);
    await savePreferences({ language: next });
    if (isExtensionContext()) {
      await sendRuntimeMessage({
        type: "UPDATE_PREFERENCES",
        payload: { language: next },
      });
    }
  };

  const handleDifficultyChange = async (next: DifficultyLevel) => {
    setDifficultyLevel(next);
    await savePreferences({ difficultyLevel: next });
    if (isExtensionContext()) {
      await sendRuntimeMessage({
        type: "UPDATE_PREFERENCES",
        payload: { difficultyLevel: next },
      });
    }
  };

  const handleOpenSidePanel = async () => {
    setErrorMessage(null);
    setStatusMessage(null);

    if (!isExtensionContext()) {
      setStatusMessage(
        "Side panel opens inside Chrome. Preview it in dev mode at /sidepanel.html.",
      );
      return;
    }

    const result = await openExtensionSidePanel();
    if (!result.ok) {
      setErrorMessage(result.error ?? "Unable to open side panel.");
    }
  };

  const handleStartLearning = async () => {
    setStarting(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      await savePreferences({ language, difficultyLevel });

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
            language,
            difficultyLevel,
          },
        });

        if (!response.ok || !response.data) {
          setErrorMessage(response.error ?? "Could not start learning session.");
        } else {
          setSession(response.data);
          setStatusMessage(
            response.data.status === "ready"
              ? "Lesson ready in the LinguaLearn side panel."
              : response.data.errorMessage ?? "Session updated.",
          );
        }
      } else {
        const sampleText =
          "Photosynthesis is the process by which green plants convert light energy into chemical energy using chlorophyll.";
        const pipeline = await runLearningPipeline({
          text: sampleText,
          language,
          difficultyLevel,
        });
        const localSession: LearningSession = {
          id: crypto.randomUUID(),
          text: sampleText,
          sourceType: "webpage",
          pageTitle: "Sample Lesson: Photosynthesis",
          sourceUrl: "",
          language,
          difficultyLevel,
          status: "ready",
          errorMessage: null,
          translation: pipeline.translation,
          explanation: pipeline.explanation,
          concepts: pipeline.concepts,
          assessment: pipeline.assessment,
          updatedAt: new Date().toISOString(),
        };
        await saveActiveSession(localSession);
        setSession(localSession);
        setStatusMessage("Sample lesson generated via FastAPI.");
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : `Failed to reach ${getApiBaseUrl()}`,
      );
    } finally {
      setStarting(false);
    }
  };

  return (
    <main className="w-[380px] bg-slate-50 p-4 text-slate-900">
      <header className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-teal-500 text-sm font-bold text-white shadow-sm">
            L
          </div>
          <div>
            <h1 className="text-base font-bold leading-tight text-slate-900">
              LinguaLearn
            </h1>
            <p className="text-[11px] text-slate-500">
              Multilingual AI Study Companion
            </p>
          </div>
        </div>
        <StatusBadge
          online={apiOnline}
          checking={checkingHealth}
          onRefresh={() => void checkBackend()}
        />
      </header>

      <section className="mt-4 space-y-4">
        <LanguageSelector
          value={language}
          onChange={(next) => void handleLanguageChange(next)}
        />

        <DifficultySelector
          value={difficultyLevel}
          onChange={(next) => void handleDifficultyChange(next)}
        />

        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={starting}
            onClick={() => void handleStartLearning()}
            className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {starting ? "Preparing Lesson..." : "Start Learning"}
          </button>

          <button
            type="button"
            onClick={() => void handleOpenSidePanel()}
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Open Side Panel
          </button>
        </div>
      </section>

      {errorMessage && (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {errorMessage}
        </div>
      )}

      {statusMessage && (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {statusMessage}
        </div>
      )}

      {session && (
        <footer className="mt-3 rounded-xl border border-slate-200 bg-white p-3 text-xs">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span className="font-semibold uppercase tracking-wide">
              Active Session
            </span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
              {session.status}
            </span>
          </div>
          <p className="mt-1 truncate font-medium text-slate-800">
            {session.pageTitle || "Current Study Passage"}
          </p>
          <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
            {session.text}
          </p>
        </footer>
      )}
    </main>
  );
}
