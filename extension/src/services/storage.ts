import {
  DEFAULT_PREFERENCES,
  type LearningSession,
  type LinguaLearnStorageState,
  type UserPreferences,
} from "../types/storage";

const PREFERENCES_KEY = "lingualearn_preferences";
const SESSION_KEY = "lingualearn_active_session";

function hasChromeStorage(): boolean {
  return typeof chrome !== "undefined" && Boolean(chrome.storage?.local);
}

export async function getPreferences(): Promise<UserPreferences> {
  if (!hasChromeStorage()) {
    const raw = globalThis.localStorage?.getItem(PREFERENCES_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    try {
      return { ...DEFAULT_PREFERENCES, ...(JSON.parse(raw) as Partial<UserPreferences>) };
    } catch {
      return { ...DEFAULT_PREFERENCES };
    }
  }

  const stored = await chrome.storage.local.get(PREFERENCES_KEY);
  const value = stored[PREFERENCES_KEY] as Partial<UserPreferences> | undefined;
  return { ...DEFAULT_PREFERENCES, ...(value ?? {}) };
}

export async function savePreferences(
  updates: Partial<UserPreferences>,
): Promise<UserPreferences> {
  const current = await getPreferences();
  const next: UserPreferences = { ...current, ...updates };

  if (!hasChromeStorage()) {
    globalThis.localStorage?.setItem(PREFERENCES_KEY, JSON.stringify(next));
    return next;
  }

  await chrome.storage.local.set({ [PREFERENCES_KEY]: next });
  return next;
}

export async function getActiveSession(): Promise<LearningSession | null> {
  if (!hasChromeStorage()) {
    const raw = globalThis.localStorage?.getItem(SESSION_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as LearningSession;
    } catch {
      return null;
    }
  }

  const stored = await chrome.storage.local.get(SESSION_KEY);
  return (stored[SESSION_KEY] as LearningSession | undefined) ?? null;
}

export async function saveActiveSession(
  session: LearningSession | null,
): Promise<void> {
  if (!hasChromeStorage()) {
    if (session === null) {
      globalThis.localStorage?.removeItem(SESSION_KEY);
    } else {
      globalThis.localStorage?.setItem(SESSION_KEY, JSON.stringify(session));
    }
    return;
  }

  if (session === null) {
    await chrome.storage.local.remove(SESSION_KEY);
  } else {
    await chrome.storage.local.set({ [SESSION_KEY]: session });
  }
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
      partial.preferences = changes[PREFERENCES_KEY].newValue as UserPreferences;
    }
    if (SESSION_KEY in changes) {
      partial.activeSession =
        (changes[SESSION_KEY].newValue as LearningSession | undefined) ?? null;
    }

    if (Object.keys(partial).length > 0) {
      onUpdate(partial);
    }
  };

  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
