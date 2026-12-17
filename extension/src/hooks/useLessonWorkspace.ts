import { useCallback, useEffect, useMemo, useState } from "react";
import { getMockLessonBundle } from "../data/mockLessons";
import { fetchHealth } from "../services/apiClient";
import {
  extractFromTab,
  getActiveTab,
  isExtensionContext,
  sendRuntimeMessage,
} from "../services/messaging";
import {
  getActiveSession,
  getPreferences,
  savePreferences,
  subscribeToStorageChanges,
} from "../services/storage";
import type {
  DifficultyLevel,
  LearningLanguage,
  SourceType,
} from "../types/api";
import type { MockLessonBundle, WorkspaceTabId } from "../types/learning";
import type { ExtensionMessage } from "../types/messages";

export type WorkspaceViewState = "ready" | "loading" | "error" | "empty";

export function useLessonWorkspace() {
  const [language, setLanguage] = useState<LearningLanguage>("bn");
  const [difficultyLevel, setDifficultyLevel] =
    useState<DifficultyLevel>("beginner");
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>("translate");
  const [sourceType, setSourceType] = useState<SourceType>("webpage");
  const [lessonTitle, setLessonTitle] = useState(
    "Photosynthesis & Cellular Energy",
  );
  const [studyText, setStudyText] = useState<string>(
    () => getMockLessonBundle("bn", "beginner").originalText,
  );
  const [viewState, setViewState] = useState<WorkspaceViewState>("ready");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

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

    void getActiveSession().then((session) => {
      if (session?.text) {
        setStudyText(session.text);
        setLessonTitle(session.pageTitle || "Captured Study Passage");
        setSourceType(session.sourceType);
      }
    });

    const unsubscribeStorage = subscribeToStorageChanges((changes) => {
      if (changes.preferences) {
        setLanguage(changes.preferences.language);
        setDifficultyLevel(changes.preferences.difficultyLevel);
      }
      if (changes.activeSession) {
        setStudyText(changes.activeSession.text);
        setLessonTitle(
          changes.activeSession.pageTitle || "Captured Study Passage",
        );
        setSourceType(changes.activeSession.sourceType);
        setViewState("ready");
      }
    });

    const handleMessage = (message: ExtensionMessage) => {
      if (message.type === "SESSION_UPDATED") {
        setStudyText(message.payload.text);
        setLessonTitle(message.payload.pageTitle || "Captured Study Passage");
        setSourceType(message.payload.sourceType);
        setViewState("ready");
      }
    };

    if (isExtensionContext() && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener(handleMessage);
    }

    return () => {
      unsubscribeStorage();
      if (isExtensionContext() && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.removeListener(handleMessage);
      }
    };
  }, [checkBackend]);

  const updateLanguage = useCallback(async (next: LearningLanguage) => {
    setLanguage(next);
    await savePreferences({ language: next });
    if (isExtensionContext()) {
      void sendRuntimeMessage({
        type: "UPDATE_PREFERENCES",
        payload: { language: next },
      });
    }
  }, []);

  const updateDifficulty = useCallback(async (next: DifficultyLevel) => {
    setDifficultyLevel(next);
    await savePreferences({ difficultyLevel: next });
    if (isExtensionContext()) {
      void sendRuntimeMessage({
        type: "UPDATE_PREFERENCES",
        payload: { difficultyLevel: next },
      });
    }
  }, []);

  const updateStudyText = useCallback((nextText: string) => {
    setStudyText(nextText);
    if (!nextText.trim()) {
      setViewState("empty");
      return;
    }
    setViewState((prev) => (prev === "empty" ? "ready" : prev));
  }, []);

  const loadSampleLesson = useCallback(() => {
    const sample = getMockLessonBundle(language, difficultyLevel);
    setStudyText(sample.originalText);
    setLessonTitle(sample.title);
    setSourceType(sample.sourceType);
    setErrorMessage(null);
    setViewState("ready");
  }, [difficultyLevel, language]);

  const captureActiveTab = useCallback(async () => {
    setErrorMessage(null);
    const tab = await getActiveTab();
    if (!tab?.id) {
      setErrorMessage(
        "Active tab capture is only available inside Chrome. Edit or load the sample lesson below.",
      );
      setViewState("error");
      return;
    }

    setViewState("loading");
    const extracted = await extractFromTab(tab.id);
    if (!extracted.ok || !extracted.data) {
      setErrorMessage(
        extracted.error ?? "Unable to extract text from the active tab.",
      );
      setViewState("error");
      return;
    }

    setStudyText(extracted.data.text);
    setLessonTitle(extracted.data.pageTitle || "Captured Page");
    setSourceType(extracted.data.sourceType);
    setViewState("ready");
  }, []);

  const refreshLesson = useCallback(() => {
    if (!studyText.trim()) {
      setViewState("empty");
      return;
    }
    setErrorMessage(null);
    setViewState("loading");
    window.setTimeout(() => {
      setViewState("ready");
    }, 350);
  }, [studyText]);

  const speakPassage = useCallback(() => {
    if (!studyText.trim() || !("speechSynthesis" in window)) return;
    const utterance = new SpeechSynthesisUtterance(studyText.slice(0, 500));
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }, [studyText]);

  const lesson: MockLessonBundle = useMemo(
    () =>
      getMockLessonBundle(language, difficultyLevel, studyText, lessonTitle),
    [difficultyLevel, language, lessonTitle, studyText],
  );

  return {
    language,
    difficultyLevel,
    activeTab,
    sourceType,
    lessonTitle,
    studyText,
    viewState,
    errorMessage,
    apiOnline,
    checkingHealth,
    lesson,
    setActiveTab,
    updateLanguage,
    updateDifficulty,
    updateStudyText,
    loadSampleLesson,
    captureActiveTab,
    refreshLesson,
    speakPassage,
    checkBackend,
  };
}
