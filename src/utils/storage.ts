import type {Conversation, UserPreferences} from '../types';

const PREFS_KEY = 'jarvis_ai_v1_prefs';
const CONVOS_KEY = 'jarvis_ai_v1_conversations';
const GUEST_SESSION_KEY = 'jarvis_ai_v1_guest_active';

const MAX_STORED_CONVERSATIONS = 40;
const MAX_MESSAGES_PER_CONVO = 100;

export const DEFAULT_PREFERENCES: UserPreferences = {
  displayName: 'Guest User',
  preferredLanguage: 'hi',
  theme: 'dark',
  notificationsEnabled: false,
  saveLocalHistory: true,
  enterToSend: true,
  showRightPanel: true,
  updatedAt: new Date().toISOString(),
};

export function loadGuestSessionActive(): boolean {
  try {
    return window.localStorage.getItem(GUEST_SESSION_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveGuestSessionActive(active: boolean): void {
  try {
    if (active) {
      window.localStorage.setItem(GUEST_SESSION_KEY, 'true');
    } else {
      window.localStorage.removeItem(GUEST_SESSION_KEY);
    }
  } catch {
    // Ignore storage quota errors in restricted private browsing
  }
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      displayName:
        typeof parsed.displayName === 'string' && parsed.displayName.trim()
          ? parsed.displayName.trim().slice(0, 60)
          : DEFAULT_PREFERENCES.displayName,
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      notificationsEnabled: Boolean(parsed.notificationsEnabled),
      saveLocalHistory:
        parsed.saveLocalHistory === undefined ? true : Boolean(parsed.saveLocalHistory),
      enterToSend: parsed.enterToSend === undefined ? true : Boolean(parsed.enterToSend),
      showRightPanel:
        parsed.showRightPanel === undefined ? true : Boolean(parsed.showRightPanel),
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadConversations(): Conversation[] {
  try {
    const raw = window.localStorage.getItem(CONVOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c): c is Conversation => c && typeof c.id === 'string' && Array.isArray(c.messages))
      .slice(0, MAX_STORED_CONVERSATIONS);
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[], enabled: boolean): void {
  try {
    if (!enabled) {
      window.localStorage.removeItem(CONVOS_KEY);
      return;
    }
    const trimmed = conversations.slice(0, MAX_STORED_CONVERSATIONS).map((c) => ({
      ...c,
      title: c.title.slice(0, 120),
      messages: c.messages.slice(-MAX_MESSAGES_PER_CONVO),
    }));
    window.localStorage.setItem(CONVOS_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearAllLocalConversations(): void {
  try {
    window.localStorage.removeItem(CONVOS_KEY);
  } catch {
    // Ignore
  }
}

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function exportConversationsAsJson(
  conversations: Conversation[],
  storageMode: 'firebase-cloud' | 'local-guest' = 'local-guest',
): void {
  const payload = {
    app: 'JARVIS AI',
    phase: 3,
    storageMode,
    exportedAt: new Date().toISOString(),
    conversations,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `jarvis-ai-conversations-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
