import { useCallback, useEffect, useState } from "react";
import { DifficultySelector } from "../components/DifficultySelector";
import { LanguageSelector } from "../components/LanguageSelector";
import { StatusBadge } from "../components/StatusBadge";
import {
  fetchHealth,
  runLearningPipeline,
  synthesizeSpeech,
} from "../services/apiClient";
import {
  extractFromTab,
  getActiveTab,
  isExtensionContext,
  sendRuntimeMessage,
} from "../services/messaging";
import {
  getActiveSession,
  getPreferences,
  saveActiveSession,
  savePreferences,
  subscribeToStorageChanges,
} from "../services/storage";
import {
  toBackendTargetLanguage,
  type DifficultyLevel,
  type LearningLanguage,
} from "../types/api";
import type { ExtensionMessage } from "../types/messages";
import type { LearningSession } from "../types/storage";

type StudyTab = "explain" | "translate" | "concepts" | "quiz";

export default function SidePanelApp() {
  const [language, setLanguage] = useState<LearningLanguage>("bn");
  const [difficultyLevel, setDifficultyLevel] =
    useState<DifficultyLevel>("beginner");
  const [studyText, setStudyText] = useState(
    "Photosynthesis is the process by which green plants convert light energy into chemical energy using chlorophyll.",
  );
  const [pageTitle, setPageTitle] = useState("Sample Lesson: Photosynthesis");
  const [session, setSession] = useState<LearningSession | null>(null);
  const [activeTab, setActiveTab] = useState<StudyTab>("explain");
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>(
    {},
  );
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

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

    void getActiveSession().then((existing) => {
      if (existing) {
        setSession(existing);
        setStudyText(existing.text);
        setPageTitle(existing.pageTitle || "Current Study Passage");
      }
    });

    const unsubscribeStorage = subscribeToStorageChanges((changes) => {
      if (changes.preferences) {
        setLanguage(changes.preferences.language);
        setDifficultyLevel(changes.preferences.difficultyLevel);
      }
      if (changes.activeSession !== undefined) {
        setSession(changes.activeSession);
        if (changes.activeSession) {
          setStudyText(changes.activeSession.text);
          setPageTitle(
            changes.activeSession.pageTitle || "Current Study Passage",
          );
          setBusy(changes.activeSession.status === "loading");
          setError(changes.activeSession.errorMessage);
        }
      }
    });

    const messageListener = (message: ExtensionMessage) => {
      if (message.type === "SESSION_UPDATED") {
        setSession(message.payload);
        setStudyText(message.payload.text);
        setPageTitle(message.payload.pageTitle || "Current Study Passage");
        setBusy(message.payload.status === "loading");
        setError(message.payload.errorMessage);
      }
    };

    if (isExtensionContext() && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener(messageListener);
    }

    return () => {
      unsubscribeStorage();
      if (isExtensionContext() && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.removeListener(messageListener);
      }
    };
  }, [checkBackend]);

  const handleLanguageChange = async (next: LearningLanguage) => {
    setLanguage(next);
    await savePreferences({ language: next });
  };

  const handleDifficultyChange = async (next: DifficultyLevel) => {
    setDifficultyLevel(next);
    await savePreferences({ difficultyLevel: next });
  };

  const handleCaptureTab = async () => {
    setError(null);
    const tab = await getActiveTab();
    if (!tab?.id) {
      setError("No active tab available. Paste study text below.");
      return;
    }

    const extracted = await extractFromTab(tab.id);
    if (!extracted.ok || !extracted.data) {
      setError(extracted.error ?? "Unable to extract text from the active tab.");
      return;
    }

    setStudyText(extracted.data.text);
    setPageTitle(extracted.data.pageTitle || "Captured Page");
  };

  const handleRunLesson = async () => {
    if (!studyText.trim()) return;
    setBusy(true);
    setError(null);
    setSelectedAnswers({});

    try {
      await savePreferences({ language, difficultyLevel });

      if (isExtensionContext()) {
        const response = await sendRuntimeMessage<LearningSession>({
          type: "START_LEARNING_SESSION",
          payload: {
            text: studyText,
            pageTitle,
            language,
            difficultyLevel,
          },
        });
        if (!response.ok || !response.data) {
          setError(response.error ?? "Failed to update learning session.");
        } else {
          setSession(response.data);
          setError(response.data.errorMessage);
        }
      } else {
        const result = await runLearningPipeline({
          text: studyText,
          language,
          difficultyLevel,
        });
        const localSession: LearningSession = {
          id: crypto.randomUUID(),
          text: studyText,
          sourceType: "webpage",
          pageTitle,
          sourceUrl: "",
          language,
          difficultyLevel,
          status: "ready",
          errorMessage: null,
          translation: result.translation,
          explanation: result.explanation,
          concepts: result.concepts,
          assessment: result.assessment,
          updatedAt: new Date().toISOString(),
        };
        await saveActiveSession(localSession);
        setSession(localSession);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleSpeak = async () => {
    setSpeechNotice(null);
    try {
      const res = await synthesizeSpeech({
        text: studyText.slice(0, 500),
        language: toBackendTargetLanguage(language),
      });
      if (!res.audio_available && "speechSynthesis" in window) {
        const utterance = new SpeechSynthesisUtterance(res.fallback_text);
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utterance);
        setSpeechNotice("Playing via browser Web Speech fallback.");
      } else {
        setSpeechNotice(res.notice ?? "Speech synthesis ready.");
      }
    } catch (err) {
      setSpeechNotice(
        err instanceof Error ? err.message : "Speech preview unavailable.",
      );
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-teal-500 text-xs font-bold text-white">
              L
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900">
                LinguaLearn Workspace
              </h1>
              <p className="max-w-[200px] truncate text-[11px] text-slate-500">
                {pageTitle}
              </p>
            </div>
          </div>
          <StatusBadge
            online={apiOnline}
            checking={checkingHealth}
            onRefresh={() => void checkBackend()}
          />
        </div>
      </header>

      <main className="space-y-4 p-4">
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <LanguageSelector
            value={language}
            onChange={(next) => void handleLanguageChange(next)}
          />
          <DifficultySelector
            value={difficultyLevel}
            onChange={(next) => void handleDifficultyChange(next)}
          />

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="sidepanel-text"
                className="text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                Study Passage
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleSpeak()}
                  className="text-xs font-medium text-teal-700 hover:text-teal-800"
                >
                  Listen
                </button>
                <button
                  type="button"
                  onClick={() => void handleCaptureTab()}
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                >
                  Capture Tab
                </button>
              </div>
            </div>
            <textarea
              id="sidepanel-text"
              rows={4}
              value={studyText}
              onChange={(event) => setStudyText(event.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 text-xs leading-relaxed text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            {speechNotice && (
              <p className="mt-1 text-[11px] text-teal-700">{speechNotice}</p>
            )}
          </div>

          <button
            type="button"
            disabled={busy || !studyText.trim()}
            onClick={() => void handleRunLesson()}
            className="w-full rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Analyzing Passage..." : "Generate Lesson"}
          </button>
        </section>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <nav className="grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-white p-1">
          {(
            [
              { id: "explain", label: "Explain" },
              { id: "translate", label: "Translate" },
              { id: "concepts", label: "Concepts" },
              { id: "quiz", label: "Quiz" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {!session && !busy && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
            Click <strong>Start Learning</strong> from the popup or{" "}
            <strong>Generate Lesson</strong> above to view explanations,
            translations, concepts, and practice questions.
          </div>
        )}

        {session?.status === "ready" && activeTab === "explain" && session.explanation && (
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Adapted Explanation
              </span>
              <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-teal-700">
                {session.explanation.difficulty_level} · {session.explanation.mode}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-700">
              {session.explanation.simplified_summary}
            </p>
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Key Takeaways
              </h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
                {session.explanation.key_takeaways.map((point, index) => (
                  <li key={index}>{point}</li>
                ))}
              </ul>
            </div>
            {session.explanation.notice && (
              <p className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] text-slate-500">
                {session.explanation.notice}
              </p>
            )}
          </section>
        )}

        {session?.status === "ready" && activeTab === "translate" && session.translation && (
          <section className="space-y-2.5">
            {session.translation.segments.map((seg, idx) => (
              <article
                key={idx}
                className="space-y-1.5 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-sm"
              >
                <p className="font-medium text-slate-800">{seg.source_text}</p>
                {seg.bengali_text && (
                  <p className="rounded-lg bg-indigo-50/70 px-2.5 py-1.5 text-indigo-950">
                    <span className="mr-1.5 font-semibold text-indigo-700">
                      BN:
                    </span>
                    {seg.bengali_text}
                  </p>
                )}
                {seg.hindi_text && (
                  <p className="rounded-lg bg-teal-50/70 px-2.5 py-1.5 text-teal-950">
                    <span className="mr-1.5 font-semibold text-teal-700">
                      HI:
                    </span>
                    {seg.hindi_text}
                  </p>
                )}
              </article>
            ))}
          </section>
        )}

        {session?.status === "ready" && activeTab === "concepts" && session.concepts && (
          <section className="space-y-2">
            {session.concepts.nodes.map((node) => (
              <article
                key={node.id}
                className="rounded-2xl border border-slate-200 bg-white p-3 text-xs shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{node.label}</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                    score {node.importance}
                  </span>
                </div>
                {node.translated_label && (
                  <p className="mt-1 font-medium text-indigo-700">
                    {node.translated_label}
                  </p>
                )}
                {node.definition && (
                  <p className="mt-1 text-slate-600">{node.definition}</p>
                )}
              </article>
            ))}
          </section>
        )}

        {session?.status === "ready" && activeTab === "quiz" && session.assessment && (
          <section className="space-y-3">
            {session.assessment.questions.map((question, qIndex) => {
              const chosen = selectedAnswers[question.id];
              return (
                <article
                  key={question.id}
                  className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-sm"
                >
                  <p className="font-semibold text-slate-900">
                    {qIndex + 1}. {question.prompt}
                  </p>
                  <div className="space-y-1.5">
                    {question.options.map((option, optIdx) => {
                      const isChosen = chosen === optIdx;
                      const isCorrect =
                        chosen !== undefined &&
                        optIdx === question.correct_option_index;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() =>
                            setSelectedAnswers((prev) => ({
                              ...prev,
                              [question.id]: optIdx,
                            }))
                          }
                          className={`w-full rounded-xl border px-3 py-2 text-left transition ${
                            isCorrect
                              ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                              : isChosen
                                ? "border-rose-400 bg-rose-50 text-rose-900"
                                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                  {chosen !== undefined && (
                    <p className="text-[11px] text-slate-600">
                      {question.explanation}
                    </p>
                  )}
                </article>
              );
            })}
          </section>
        )}
      </main>
    </div>
  );
}
