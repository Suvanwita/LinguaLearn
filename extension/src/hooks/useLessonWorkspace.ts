import { useCallback, useEffect, useMemo, useState } from "react";
import { getMockLessonBundle } from "../data/mockLessons";
import { usePreferences } from "./usePreferences";
import { fetchHealth } from "../services/apiClient";
import {
  extractFromTab,
  getActiveTab,
  isExtensionContext,
} from "../services/messaging";
import { deriveDefaultModeForLanguage } from "../services/preferencesValidation";
import type {
  DifficultyLevel,
  LearningLanguage,
  SourceType,
} from "../types/api";
import type { MockLessonBundle, WorkspaceTabId } from "../types/learning";
import type { ExtensionMessage } from "../types/messages";

export type WorkspaceViewState = "ready" | "loading" | "error" | "empty";

export function useLessonWorkspace() {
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
      if (isExtensionContext() && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.removeListener(handleMessage);
      }
    };
  }, [checkBackend]);

  const updateLanguage = useCallback(
    async (next: LearningLanguage) => {
      const nextMode = deriveDefaultModeForLanguage(
        next,
        preferences.languageMode,
      );
      await updatePreferences({ language: next, languageMode: nextMode });
    },
    [preferences.languageMode, updatePreferences],
  );

  const updateDifficulty = useCallback(
    async (next: DifficultyLevel) => {
      await updatePreferences({ difficultyLevel: next });
    },
    [updatePreferences],
  );

  const updateStudyText = useCallback((nextText: string) => {
    setStudyText(nextText);
    if (!nextText.trim()) {
      setViewState("empty");
      return;
    }
    setViewState((prev) => (prev === "empty" ? "ready" : prev));
  }, []);

  const loadSampleLesson = useCallback(() => {
    const sample = getMockLessonBundle(
      preferences.language,
      preferences.difficultyLevel,
    );
    setStudyText(sample.originalText);
    setLessonTitle(sample.title);
    setSourceType(sample.sourceType);
    setErrorMessage(null);
    setViewState("ready");
  }, [preferences.difficultyLevel, preferences.language]);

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
      getMockLessonBundle(
        preferences.language,
        preferences.difficultyLevel,
        studyText,
        lessonTitle,
      ),
    [
      lessonTitle,
      preferences.difficultyLevel,
      preferences.language,
      studyText,
    ],
  );

  return {
    preferences,
    history,
    preferencesError,
    language: preferences.language,
    languageMode: preferences.languageMode,
    difficultyLevel: preferences.difficultyLevel,
    theme: preferences.theme,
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
    updatePreferences,
    toggleTheme,
    resetAllPreferences,
    clearHistory,
    exportSettingsJson,
    updateStudyText,
    loadSampleLesson,
    captureActiveTab,
    refreshLesson,
    speakPassage,
    checkBackend,
  };
}
