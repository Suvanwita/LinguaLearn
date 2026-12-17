import {
  DEFAULT_PREFERENCES,
  type ExportedPreferencesBundle,
  type LearningHistoryEntry,
  type LearningSession,
  type LinguaLearnStorageState,
  type StoredSessionMetadata,
  type UserPreferences,
} from "../types/storage";
import { validatePreferences } from "./preferencesValidation";

const PREFERENCES_KEY = "lingualearn_preferences";
const SESSION_KEY = "lingualearn_active_session";
const HISTORY_KEY = "lingualearn_learning_history";
const MAX_HISTORY_ITEMS = 50;

function hasChromeStorage(): boolean {
  return typeof chrome !== "undefined" && Boolean(chrome.storage?.local);
}

async function readKey<T>(key: string): Promise<T | undefined> {
  if (!hasChromeStorage()) {
    const raw = globalThis.localStorage?.getItem(key);
    if (!raw) return undefined;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return undefined;
    }
  }
  const stored = await chrome.storage.local.get(key);
  return stored[key] as T | undefined;
}

async function writeKey(key: string, value: unknown): Promise<void> {
  if (!hasChromeStorage()) {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
    return;
  }
  await chrome.storage.local.set({ [key]: value });
}

async function removeKey(key: string): Promise<void> {
  if (!hasChromeStorage()) {
    globalThis.localStorage?.removeItem(key);
    return;
  }
  await chrome.storage.local.remove(key);
}

export async function initializePreferences(): Promise<UserPreferences> {
  const existing = await readKey<unknown>(PREFERENCES_KEY);
  const { valid, sanitized } = validatePreferences(
    existing ?? DEFAULT_PREFERENCES,
    DEFAULT_PREFERENCES,
  );
  if (!existing || !valid) {
    await writeKey(PREFERENCES_KEY, sanitized);
  }
  return sanitized;
}

export async function getPreferences(): Promise<UserPreferences> {
  const existing = await readKey<unknown>(PREFERENCES_KEY);
  if (!existing) {
    return { ...DEFAULT_PREFERENCES };
  }
  return validatePreferences(existing, DEFAULT_PREFERENCES).sanitized;
}

export async function savePreferences(
  updates: Partial<UserPreferences>,
): Promise<UserPreferences> {
  const current = await getPreferences();
  const validation = validatePreferences(updates, current);

  if (!validation.valid) {
    throw new Error(validation.errors.join(" "));
  }

  await writeKey(PREFERENCES_KEY, validation.sanitized);

  if (updates.learningHistoryEnabled === false) {
    await removeKey(HISTORY_KEY);
  }

  return validation.sanitized;
}

export async function resetPreferences(): Promise<UserPreferences> {
  const fresh: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    updatedAt: new Date().toISOString(),
  };
  await writeKey(PREFERENCES_KEY, fresh);
  await removeKey(HISTORY_KEY);
  return fresh;
}

export async function exportPreferencesBundle(): Promise<ExportedPreferencesBundle> {
  const preferences = await getPreferences();
  return {
    schemaVersion: 1,
    app: "LinguaLearn",
    exportedAt: new Date().toISOString(),
    preferences,
  };
}

export async function getActiveSessionMetadata(): Promise<StoredSessionMetadata | null> {
  const stored = await readKey<StoredSessionMetadata>(SESSION_KEY);
  return stored ?? null;
}

/**
 * Persist only non-raw lesson metadata (never raw webpage text or full URLs).
 */
export async function saveActiveSessionMetadata(
  session: LearningSession | StoredSessionMetadata | null,
): Promise<void> {
  if (session === null) {
    await removeKey(SESSION_KEY);
    return;
  }

  const metadata: StoredSessionMetadata = {
    id: session.id,
    sourceType: session.sourceType,
    pageTitle: session.pageTitle,
    wordCount: session.wordCount,
    language: session.language,
    languageMode: session.languageMode,
    difficultyLevel: session.difficultyLevel,
    status: session.status,
    errorMessage: session.errorMessage,
    updatedAt: session.updatedAt,
  };
  await writeKey(SESSION_KEY, metadata);
}

export async function getLearningHistory(): Promise<LearningHistoryEntry[]> {
  const prefs = await getPreferences();
  if (!prefs.learningHistoryEnabled) {
    return [];
  }
  const items = await readKey<LearningHistoryEntry[]>(HISTORY_KEY);
  return Array.isArray(items) ? items : [];
}

export async function recordLearningHistoryEntry(
  entry: LearningHistoryEntry,
): Promise<LearningHistoryEntry[]> {
  const prefs = await getPreferences();
  if (!prefs.learningHistoryEnabled) {
    return [];
  }

  const existing = await getLearningHistory();
  const next = [entry, ...existing.filter((item) => item.id !== entry.id)].slice(
    0,
    MAX_HISTORY_ITEMS,
  );
  await writeKey(HISTORY_KEY, next);
  return next;
}

export async function clearLearningHistory(): Promise<void> {
  await removeKey(HISTORY_KEY);
}

export function subscribeToStorageChanges(
  onUpdate: (changes: Partial<LinguaLearnStorageState>) => void,
): () => void {
  if (!hasChromeStorage() || !chrome.storage.onChanged) {
    return () => {};
  }

  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ) => {
    if (areaName !== "local") return;
    const partial: Partial<LinguaLearnStorageState> = {};

    if (changes[PREFERENCES_KEY]?.newValue) {
      partial.preferences = validatePreferences(
        changes[PREFERENCES_KEY].newValue,
        DEFAULT_PREFERENCES,
      ).sanitized;
    }

    if (SESSION_KEY in changes) {
      partial.activeSession =
        (changes[SESSION_KEY].newValue as StoredSessionMetadata | undefined) ??
        null;
    }

    if (HISTORY_KEY in changes) {
      const nextHistory = changes[HISTORY_KEY].newValue;
      partial.learningHistory = Array.isArray(nextHistory)
        ? (nextHistory as LearningHistoryEntry[])
        : [];
    }

    if (Object.keys(partial).length > 0) {
      onUpdate(partial);
    }
  };

  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
