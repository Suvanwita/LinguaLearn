import { useCallback, useEffect, useState } from "react";
import { isExtensionContext, sendRuntimeMessage } from "../services/messaging";
import {
  clearLearningHistory,
  exportPreferencesBundle,
  getLearningHistory,
  getPreferences,
  initializePreferences,
  resetPreferences,
  savePreferences,
  subscribeToStorageChanges,
} from "../services/storage";
import type { ExtensionMessage } from "../types/messages";
import {
  DEFAULT_PREFERENCES,
  type LearningHistoryEntry,
  type UserPreferences,
} from "../types/storage";

export function usePreferences() {
  const [preferences, setPreferences] =
    useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [history, setHistory] = useState<LearningHistoryEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [preferences.theme]);

  useEffect(() => {
    let active = true;

    void initializePreferences()
      .then(async (prefs) => {
        if (!active) return;
        setPreferences(prefs);
        const items = prefs.learningHistoryEnabled
          ? await getLearningHistory()
          : [];
        if (active) {
          setHistory(items);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active) {
          void getPreferences().then((prefs) => {
            if (active) {
              setPreferences(prefs);
              setLoaded(true);
            }
          });
        }
      });

    const unsubscribeStorage = subscribeToStorageChanges((changes) => {
      if (changes.preferences) {
        setPreferences(changes.preferences);
        if (!changes.preferences.learningHistoryEnabled) {
          setHistory([]);
        }
      }
      if (changes.learningHistory) {
        setHistory(changes.learningHistory);
      }
    });

    const handleRuntimeMessage = (message: ExtensionMessage) => {
      if (message.type === "PREFERENCES_UPDATED") {
        setPreferences(message.payload);
        if (!message.payload.learningHistoryEnabled) {
          setHistory([]);
        }
      }
    };

    if (isExtensionContext() && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener(handleRuntimeMessage);
    }

    return () => {
      active = false;
      unsubscribeStorage();
      if (isExtensionContext() && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.removeListener(handleRuntimeMessage);
      }
    };
  }, []);

  const updatePreferences = useCallback(
    async (updates: Partial<UserPreferences>): Promise<UserPreferences | null> => {
      setError(null);
      try {
        const updated = await savePreferences(updates);
        setPreferences(updated);
        if (!updated.learningHistoryEnabled) {
          setHistory([]);
        }
        if (isExtensionContext()) {
          void sendRuntimeMessage<UserPreferences>({
            type: "UPDATE_PREFERENCES",
            payload: updates,
          });
        }
        return updated;
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to save preferences.",
        );
        return null;
      }
    },
    [],
  );

  const toggleTheme = useCallback(() => {
    const nextTheme = preferences.theme === "dark" ? "light" : "dark";
    void updatePreferences({ theme: nextTheme });
  }, [preferences.theme, updatePreferences]);

  const resetAllPreferences = useCallback(async () => {
    setError(null);
    const reset = await resetPreferences();
    setPreferences(reset);
    setHistory([]);
    if (isExtensionContext()) {
      void sendRuntimeMessage<UserPreferences>({
        type: "RESET_PREFERENCES",
      });
    }
    return reset;
  }, []);

  const clearHistory = useCallback(async () => {
    await clearLearningHistory();
    setHistory([]);
  }, []);

  const exportSettingsJson = useCallback(async (): Promise<string> => {
    const bundle = await exportPreferencesBundle();
    return JSON.stringify(bundle, null, 2);
  }, []);

  return {
    preferences,
    history,
    loaded,
    error,
    updatePreferences,
    toggleTheme,
    resetAllPreferences,
    clearHistory,
    exportSettingsJson,
  };
}
