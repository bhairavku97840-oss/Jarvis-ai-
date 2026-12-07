/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {Component, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudOff,
  Download,
  Globe,
  Home,
  Languages,
  Loader2,
  LogOut,
  MailCheck,
  Menu,
  MessageSquareText,
  Mic,
  PanelRight,
  Plus,
  Search,
  Settings,
  Smartphone,
  Trash2,
  User,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  ComingSoonFeature,
  Conversation,
  LanguageCode,
  ServerStatus,
  UserPreferences,
  WorkspaceView,
} from './types';
import {
  COMING_SOON_FEATURES,
  LANGUAGES,
  getLanguageByCode,
  getUICopy,
} from './data/languages';
import {
  clearAllLocalConversations,
  createId,
  exportConversationsAsJson,
  loadConversations,
  loadGuestSessionActive,
  loadPreferences,
  saveConversations,
  saveGuestSessionActive,
  savePreferences,
} from './utils/storage';
import {fetchServerStatus, streamChatReply} from './services/chatApi';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {FirebaseProvider, useFirebase} from './contexts/FirebaseContext';
import {isOfflineFirestoreError, isQuotaExceededError} from './firebase';
import {
  appendUserMessageCloud,
  clearAllConversationsCloud,
  createConversationWithUserMessageCloud,
  deleteConversationCloud,
  ensureUserProfileCloud,
  fetchAllMessagesForExport,
  sanitizeDocId,
  saveAssistantMessageCloud,
  saveUserPreferencesCloud,
  saveVoiceTurnCloud,
  subscribeConversationMessages,
  subscribeUserConversations,
  uploadLocalConversationsToCloud,
} from './services/firestoreSync';
import {JarvisOrb} from './components/JarvisOrb';
import {AuthFlow} from './components/AuthFlow';
import {DashboardHome} from './components/DashboardHome';
import {ChatView} from './components/ChatView';
import {LiveVoiceView} from './components/LiveVoiceView';
import {PhoneControlView} from './components/PhoneControlView';
import {SettingsView} from './components/SettingsView';
import {RightInfoPanel} from './components/RightInfoPanel';
import {ComingSoonModal, ConfirmDialog} from './components/ComingSoonModal';
import {OfflineBanner, PWAInstallButton, PWAInstallView} from './components/PWAInstallPanel';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

function formatBoundaryMessage(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as {error?: string; operationType?: string; path?: string};
    if (parsed && typeof parsed.error === 'string') {
      if (/quota exceeded/i.test(parsed.error)) {
        return 'Cloud Firestore daily free-tier quota exceeded. Your quota resets at midnight Pacific time. Local Guest Mode remains available.';
      }
      if (/permission/i.test(parsed.error)) {
        return `Cloud database permission error during ${parsed.operationType || 'operation'} on ${parsed.path || 'data'}. Please verify your email or sign in again.`;
      }
      return parsed.error;
    }
  } catch {
    // plain message
  }
  return raw || 'Unexpected error';
}

class AppErrorBoundary extends Component<{children: React.ReactNode}, ErrorBoundaryState> {
  state: ErrorBoundaryState = {hasError: false, message: ''};

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {hasError: true, message: formatBoundaryMessage(error?.message || 'Unexpected error')};
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#080B12] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#101827] border border-white/10 p-6 text-center space-y-4">
            <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
            <h1 className="font-display text-lg font-semibold">Something went wrong</h1>
            <p className="text-xs text-slate-400 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 h-10 rounded-xl bg-[#168BFF] text-sm font-medium text-white cursor-pointer"
            >
              Reload JARVIS AI
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function buildConversationTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= 42) return cleaned;
  return `${cleaned.slice(0, 42).trim()}…`;
}

function dedupeMessages(messages: ChatMessage[]): ChatMessage[] {
  const map = new Map<string, ChatMessage>();
  for (const m of messages) {
    map.set(m.id, m);
  }
  return Array.from(map.values()).sort((a, b) => {
    const cmp = a.timestamp.localeCompare(b.timestamp);
    if (cmp !== 0) return cmp;
    if (a.role !== b.role) return a.role === 'user' ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
}

function JarvisWorkspace() {
  const isOnline = useOnlineStatus();
  const {
    authReady,
    user,
    isEmailVerified,
    canSyncFirestore,
    firestoreStatus,
    syncStatus,
    setSyncStatus,
    resendVerificationEmail,
    refreshAuthUser,
    signOutUser,
  } = useFirebase();

  const [guestActive, setGuestActive] = useState<boolean>(() => loadGuestSessionActive());
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadPreferences());
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations());
  const [localGuestCount, setLocalGuestCount] = useState<number>(() => loadConversations().length);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [view, setView] = useState<WorkspaceView>('dashboard');
  const [draft, setDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [targetLanguage, setTargetLanguage] = useState<LanguageCode>(() =>
    preferences.preferredLanguage === 'hi' ? 'en' : 'hi',
  );
  const [isLoading, setIsLoading] = useState(false);
  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [comingSoonId, setComingSoonId] = useState<ComingSoonFeature['id'] | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [clearAllConfirmOpen, setClearAllConfirmOpen] = useState(false);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [verifyBannerMsg, setVerifyBannerMsg] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const profileReadyUidRef = useRef<string | null>(null);
  const prefsDirtyRef = useRef(false);
  const lastSavedPrefsJsonRef = useRef<string>('');
  const streamingMsgRef = useRef<{convoId: string; msgId: string; message: ChatMessage} | null>(
    null,
  );
  const previousCloudModeRef = useRef<boolean>(false);

  const language = preferences.preferredLanguage;
  const langMeta = getLanguageByCode(language);
  const copy = getUICopy(language);
  const isHi = language === 'hi';

  const uid = user?.uid ?? null;
  const isEntered = Boolean(user || guestActive);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.photoURL]);

  // Apply dark/light theme class + HTML lang/dir attributes
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.lang = langMeta.code;
    root.dir = langMeta.dir;

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', preferences.theme === 'dark' ? '#080B12' : '#F5F7FB');
    }
  }, [preferences.theme, langMeta.code, langMeta.dir]);

  // Always persist UI preferences locally for instant reload
  useEffect(() => {
    savePreferences(preferences);
  }, [preferences]);

  // Persist conversations to localStorage strictly when NOT in verified cloud mode
  // so authenticated users' private cloud chats never leak into shared browser guest storage.
  useEffect(() => {
    if (canSyncFirestore) return;
    saveConversations(conversations, preferences.saveLocalHistory);
    setLocalGuestCount(preferences.saveLocalHistory ? conversations.length : 0);
  }, [conversations, preferences.saveLocalHistory, canSyncFirestore]);

  // Handle transition between Local Guest Mode and Authenticated Cloud Mode
  useEffect(() => {
    if (!authReady) return;
    const wasCloud = previousCloudModeRef.current;
    previousCloudModeRef.current = canSyncFirestore;

    if (canSyncFirestore && !wasCloud) {
      setLocalGuestCount(loadConversations().length);
      setConversations([]);
      setActiveConversationId(null);
      setCloudNotice(null);
    } else if (!canSyncFirestore && wasCloud) {
      profileReadyUidRef.current = null;
      setConversations(loadConversations());
      setActiveConversationId(null);
      setCloudNotice(null);
    }
  }, [authReady, canSyncFirestore]);

  // Hydrate / create /users/{uid} profile and attach real-time conversations listener
  useEffect(() => {
    if (!authReady || !canSyncFirestore || !uid || !user) return;

    let cancelled = false;
    let unsubConversations: (() => void) | null = null;
    setSyncStatus('syncing');

    const startSync = async () => {
      try {
        const localPrefs = loadPreferences();
        const hydrated = await ensureUserProfileCloud(user, localPrefs);
        if (cancelled) return;
        profileReadyUidRef.current = uid;
        lastSavedPrefsJsonRef.current = JSON.stringify({
          displayName: hydrated.displayName,
          preferredLanguage: hydrated.preferredLanguage,
          theme: hydrated.theme,
          notificationsEnabled: hydrated.notificationsEnabled,
          saveLocalHistory: hydrated.saveLocalHistory,
          enterToSend: hydrated.enterToSend,
          showRightPanel: hydrated.showRightPanel,
        });
        prefsDirtyRef.current = false;
        setPreferences(hydrated);
        setCloudNotice(null);

        unsubConversations = subscribeUserConversations(
          uid,
          (headers, fromCache) => {
            if (cancelled) return;
            setConversations((prev) => {
              const prevMap = new Map(prev.map((c) => [c.id, c]));
              const nextList: Conversation[] = headers.map((h) => {
                const existing = prevMap.get(h.id);
                return {
                  id: h.id,
                  title: h.title,
                  language: h.language,
                  createdAt: h.createdAt,
                  updatedAt: h.updatedAt,
                  messageCount: h.messageCount,
                  messages: existing ? existing.messages : [],
                };
              });

              // Keep any active optimistic streaming conversation not yet reflected in snapshot
              const streaming = streamingMsgRef.current;
              if (streaming && !nextList.some((c) => c.id === streaming.convoId)) {
                const optimistic = prevMap.get(streaming.convoId);
                if (optimistic) {
                  nextList.unshift(optimistic);
                }
              }

              return nextList;
            });
            setSyncStatus(fromCache && !navigator.onLine ? 'offline' : 'synced');
          },
          (err) => {
            if (cancelled) return;
            if (isQuotaExceededError(err)) {
              setSyncStatus('error');
              setCloudNotice(
                isHi
                  ? 'Firestore दैनिक मुफ्त कोटा समाप्त हो गया है (कल रीसेट होगा)। आप लोकल गेस्ट मोड में जारी रख सकते हैं।'
                  : 'Firestore daily free-tier quota exceeded (resets midnight Pacific).',
              );
            } else if (isOfflineFirestoreError(err)) {
              setSyncStatus('offline');
            } else {
              setSyncStatus('error');
              setCloudNotice(
                isHi
                  ? 'क्लाउड चैट लोड करने में समस्या आई। कृपया पुनः लॉगिन करें या नेटवर्क जांचें।'
                  : 'Unable to sync cloud conversations right now. Check your connection or re-sign in.',
              );
            }
          },
        );
      } catch (err) {
        if (cancelled) return;
        if (isQuotaExceededError(err)) {
          setSyncStatus('error');
          setCloudNotice(
            isHi
              ? 'Firestore दैनिक मुफ्त कोटा समाप्त हो गया है।'
              : 'Firestore daily free-tier quota exceeded (resets midnight Pacific).',
          );
        } else if (isOfflineFirestoreError(err)) {
          setSyncStatus('offline');
        } else {
          setSyncStatus('error');
          setCloudNotice(
            isHi
              ? 'क्लाउड प्रोफ़ाइल सिंक नहीं हो सकी। चैट अभी भी उपयोग की जा सकती है।'
              : 'Could not sync your cloud profile yet. Chat remains available.',
          );
        }
      }
    };

    void startSync();

    return () => {
      cancelled = true;
      unsubConversations?.();
    };
  }, [authReady, canSyncFirestore, uid, user, isHi, setSyncStatus]);

  // Attach real-time messages listener strictly for the active conversation (quota-efficient)
  useEffect(() => {
    if (!authReady || !canSyncFirestore || !uid || !activeConversationId) return;

    const currentConvoId = activeConversationId;
    const unsub = subscribeConversationMessages(
      uid,
      currentConvoId,
      (cloudMessages, fromCache) => {
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== currentConvoId) return c;
            const merged = [...cloudMessages];
            const streaming = streamingMsgRef.current;
            if (streaming && streaming.convoId === currentConvoId) {
              const idx = merged.findIndex((m) => m.id === streaming.msgId);
              if (idx >= 0) {
                merged[idx] = streaming.message;
              } else {
                merged.push(streaming.message);
              }
            }
            const deduped = dedupeMessages(merged);
            return {
              ...c,
              messageCount: Math.max(c.messageCount ?? 0, deduped.length),
              messages: deduped,
            };
          }),
        );
        setSyncStatus(fromCache && !navigator.onLine ? 'offline' : 'synced');
      },
      (err) => {
        if (isOfflineFirestoreError(err)) {
          setSyncStatus('offline');
        } else if (isQuotaExceededError(err)) {
          setSyncStatus('error');
        }
      },
    );

    return unsub;
  }, [authReady, canSyncFirestore, uid, activeConversationId, setSyncStatus]);

  // Debounced cloud sync for user preferences (skips no-op writes & never writes on keystrokes)
  useEffect(() => {
    if (!canSyncFirestore || !uid || !prefsDirtyRef.current) return;
    if (profileReadyUidRef.current !== uid) return;

    const fingerprint = JSON.stringify({
      displayName: preferences.displayName,
      preferredLanguage: preferences.preferredLanguage,
      theme: preferences.theme,
      notificationsEnabled: preferences.notificationsEnabled,
      saveLocalHistory: preferences.saveLocalHistory,
      enterToSend: preferences.enterToSend,
      showRightPanel: preferences.showRightPanel,
    });
    if (fingerprint === lastSavedPrefsJsonRef.current) {
      prefsDirtyRef.current = false;
      return;
    }

    const timer = window.setTimeout(() => {
      void saveUserPreferencesCloud(uid, preferences)
        .then(() => {
          lastSavedPrefsJsonRef.current = fingerprint;
          prefsDirtyRef.current = false;
        })
        .catch((err) => {
          if (isOfflineFirestoreError(err)) {
            setSyncStatus('offline');
          }
        });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [canSyncFirestore, uid, preferences, setSyncStatus]);

  // Sync Firebase Auth displayName when an unverified email user enters
  useEffect(() => {
    if (user && !isEmailVerified && user.displayName && preferences.displayName === 'Guest User') {
      setPreferences((prev) => ({
        ...prev,
        displayName: user.displayName!.slice(0, 60),
      }));
    }
  }, [user, isEmailVerified, preferences.displayName]);

  // Fetch real backend status on startup and when returning online
  useEffect(() => {
    if (!isOnline) return;
    let cancelled = false;
    fetchServerStatus()
      .then((status) => {
        if (!cancelled) setServerStatus(status);
      })
      .catch(() => {
        if (!cancelled) setServerStatus(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isOnline]);

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    prefsDirtyRef.current = true;
    setPreferences((prev) => ({
      ...prev,
      ...patch,
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const handleContinueAsGuest = useCallback(
    (name?: string) => {
      if (name) {
        updatePreferences({displayName: name});
      }
      saveGuestSessionActive(true);
      setGuestActive(true);
      setConversations(loadConversations());
      setView('dashboard');
    },
    [updatePreferences],
  );

  const handleLogout = useCallback(async () => {
    abortRef.current?.abort();
    streamingMsgRef.current = null;
    setIsLoading(false);
    setMobileSidebarOpen(false);
    saveGuestSessionActive(false);
    setGuestActive(false);
    setActiveConversationId(null);
    setCloudNotice(null);
    setVerifyBannerMsg(null);
    if (user) {
      profileReadyUidRef.current = null;
      setConversations([]);
      try {
        await signOutUser();
      } catch (err) {
        console.error('Sign-out error:', err);
      }
    }
  }, [user, signOutUser]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId],
  );

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q)),
    );
  }, [conversations, searchQuery]);

  const totalMessageCount = useMemo(
    () =>
      conversations.reduce(
        (sum, c) => sum + (c.messages.length > 0 ? c.messages.length : c.messageCount ?? 0),
        0,
      ),
    [conversations],
  );

  const handleNewChat = useCallback((targetView: 'chat' | 'translate' = 'chat') => {
    abortRef.current?.abort();
    streamingMsgRef.current = null;
    setIsLoading(false);
    setActiveConversationId(null);
    setView(targetView);
    setMobileSidebarOpen(false);
  }, []);

  const handleSelectConversation = useCallback((id: string) => {
    setActiveConversationId(id);
    setView('chat');
    setMobileSidebarOpen(false);
  }, []);

  const handleConfirmDeleteConversation = useCallback(async () => {
    if (!deleteTargetId) return;
    const idToDelete = deleteTargetId;
    setDeleteTargetId(null);

    setConversations((prev) => prev.filter((c) => c.id !== idToDelete));
    if (activeConversationId === idToDelete) {
      setActiveConversationId(null);
      setView('dashboard');
    }

    if (canSyncFirestore && uid) {
      try {
        await deleteConversationCloud(uid, idToDelete);
      } catch (err) {
        if (isOfflineFirestoreError(err)) {
          setSyncStatus('offline');
        } else {
          setCloudNotice(
            isHi ? 'क्लाउड से बातचीत हटाने में त्रुटि आई।' : 'Failed to delete conversation from cloud.',
          );
        }
      }
    }
  }, [deleteTargetId, activeConversationId, canSyncFirestore, uid, isHi, setSyncStatus]);

  const handleConfirmClearAll = useCallback(async () => {
    abortRef.current?.abort();
    streamingMsgRef.current = null;
    setIsLoading(false);
    setConversations([]);
    setActiveConversationId(null);
    setClearAllConfirmOpen(false);

    if (canSyncFirestore && uid) {
      try {
        await clearAllConversationsCloud(uid);
      } catch (err) {
        if (isOfflineFirestoreError(err)) {
          setSyncStatus('offline');
        } else {
          setCloudNotice(
            isHi ? 'क्लाउड इतिहास साफ़ करने में त्रुटि आई।' : 'Failed to clear cloud history.',
          );
        }
      }
    } else {
      clearAllLocalConversations();
      setLocalGuestCount(0);
    }
  }, [canSyncFirestore, uid, isHi, setSyncStatus]);

  const handleSyncLocalChatsToCloud = useCallback(async (): Promise<number> => {
    if (!canSyncFirestore || !uid) return 0;
    const localConvos = loadConversations();
    if (localConvos.length === 0) {
      setLocalGuestCount(0);
      return 0;
    }
    setSyncStatus('syncing');
    const uploaded = await uploadLocalConversationsToCloud(uid, localConvos);
    clearAllLocalConversations();
    setLocalGuestCount(0);
    setSyncStatus('synced');
    return uploaded;
  }, [canSyncFirestore, uid, setSyncStatus]);

  const handleExportConversations = useCallback(async () => {
    if (canSyncFirestore && uid) {
      const full = await fetchAllMessagesForExport(uid, conversations);
      exportConversationsAsJson(full, 'firebase-cloud');
    } else {
      exportConversationsAsJson(conversations, 'local-guest');
    }
  }, [canSyncFirestore, uid, conversations]);

  const dispatchMessage = useCallback(
    async (
      rawText: string,
      opts?: {mode?: 'chat' | 'translate'; convoId?: string | null; retry?: boolean},
    ) => {
      const text = rawText.trim();
      if (!text || isLoading || !isOnline) return;

      const mode = opts?.mode ?? (view === 'translate' ? 'translate' : 'chat');
      const nowIso = new Date().toISOString();
      const assistantIso = new Date(Date.now() + 1).toISOString();

      let targetConvoId = opts?.convoId !== undefined ? opts.convoId : activeConversationId;
      let priorHistory: ChatMessage[] = [];
      let isNewConvo = false;
      let newConvoTitle = '';
      let retryReplaceMsgId: string | undefined;
      let baseCountBeforeAssistant = 1;

      const existingConvo = targetConvoId
        ? conversations.find((c) => c.id === targetConvoId) ?? null
        : null;

      let assistantMsgId = sanitizeDocId(createId());
      const userMsgId = sanitizeDocId(createId());

      const userMsg: ChatMessage = {
        id: userMsgId,
        role: 'user',
        content: text,
        timestamp: nowIso,
        mode,
        targetLanguage: mode === 'translate' ? targetLanguage : undefined,
      };

      if (!targetConvoId || !existingConvo) {
        isNewConvo = true;
        targetConvoId = sanitizeDocId(createId());
        newConvoTitle =
          mode === 'translate'
            ? `${isHi ? 'अनुवाद' : 'Translate'}: ${buildConversationTitle(text)}`
            : buildConversationTitle(text);
        baseCountBeforeAssistant = 1;

        const placeholderAssistant: ChatMessage = {
          id: assistantMsgId,
          role: 'assistant',
          content: '',
          timestamp: assistantIso,
          mode,
          targetLanguage: mode === 'translate' ? targetLanguage : undefined,
        };
        streamingMsgRef.current = {
          convoId: targetConvoId,
          msgId: assistantMsgId,
          message: placeholderAssistant,
        };

        const newConvo: Conversation = {
          id: targetConvoId,
          title: newConvoTitle,
          language,
          createdAt: nowIso,
          updatedAt: nowIso,
          messageCount: 2,
          messages: [userMsg, placeholderAssistant],
        };
        setConversations((prev) => [newConvo, ...prev]);
        setActiveConversationId(targetConvoId);
      } else {
        priorHistory = opts?.retry ? existingConvo.messages.slice(0, -2) : existingConvo.messages;
        if (opts?.retry) {
          const lastMsg = existingConvo.messages[existingConvo.messages.length - 1];
          if (lastMsg && lastMsg.role === 'assistant') {
            assistantMsgId = sanitizeDocId(lastMsg.id);
            retryReplaceMsgId = assistantMsgId;
          }
          baseCountBeforeAssistant = Math.max(1, existingConvo.messages.length - 1);
        } else {
          baseCountBeforeAssistant =
            Math.max(existingConvo.messages.length, existingConvo.messageCount ?? 0) + 1;
        }

        const placeholderAssistant: ChatMessage = {
          id: assistantMsgId,
          role: 'assistant',
          content: '',
          timestamp: assistantIso,
          mode,
          targetLanguage: mode === 'translate' ? targetLanguage : undefined,
        };
        streamingMsgRef.current = {
          convoId: targetConvoId,
          msgId: assistantMsgId,
          message: placeholderAssistant,
        };

        setConversations((prev) =>
          prev
            .map((c) => {
              if (c.id !== targetConvoId) return c;
              const baseMessages = opts?.retry
                ? c.messages.slice(0, -1)
                : [...c.messages, userMsg];
              const nextMessages = dedupeMessages([...baseMessages, placeholderAssistant]);
              return {
                ...c,
                updatedAt: nowIso,
                messageCount: Math.max(baseCountBeforeAssistant + 1, nextMessages.length),
                messages: nextMessages,
              };
            })
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        );
      }

      const currentConvoId = targetConvoId;
      const shouldSyncCloud = Boolean(canSyncFirestore && uid && user);

      // Persist conversation + user message atomically to Cloud Firestore (non-blocking for AI stream)
      let userWritePromise: Promise<void> = Promise.resolve();
      if (shouldSyncCloud && uid && user) {
        setSyncStatus('syncing');
        userWritePromise = (async () => {
          try {
            if (profileReadyUidRef.current !== uid) {
              await ensureUserProfileCloud(user, preferences);
              profileReadyUidRef.current = uid;
            }
            if (isNewConvo) {
              await createConversationWithUserMessageCloud(
                uid,
                {id: currentConvoId, title: newConvoTitle, language},
                userMsg,
              );
            } else if (!opts?.retry) {
              await appendUserMessageCloud(uid, currentConvoId, userMsg, baseCountBeforeAssistant);
            }
          } catch (err) {
            if (isOfflineFirestoreError(err)) {
              setSyncStatus('offline');
            } else if (isQuotaExceededError(err)) {
              setSyncStatus('error');
              setCloudNotice(
                isHi
                  ? 'Firestore दैनिक मुफ्त कोटा समाप्त हो गया है।'
                  : 'Firestore daily free-tier quota exceeded.',
              );
            } else {
              setSyncStatus('error');
            }
          }
        })();
      }

      if (view === 'dashboard') {
        setView(mode === 'translate' ? 'translate' : 'chat');
      }
      if (!opts?.retry) {
        setDraft('');
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setIsLoading(true);

      let accumulatedReply = '';
      let finalErrorFlag = false;

      try {
        await streamChatReply({
          message: text,
          history: priorHistory,
          language,
          mode,
          targetLanguage: mode === 'translate' ? targetLanguage : undefined,
          userDisplayName:
            preferences.displayName !== 'Guest User' ? preferences.displayName : undefined,
          signal: controller.signal,
          onChunk: (delta) => {
            accumulatedReply += delta;
            if (streamingMsgRef.current?.msgId === assistantMsgId) {
              streamingMsgRef.current = {
                ...streamingMsgRef.current,
                message: {
                  ...streamingMsgRef.current.message,
                  content: accumulatedReply,
                },
              };
            }
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id !== currentConvoId) return c;
                return {
                  ...c,
                  updatedAt: new Date().toISOString(),
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId ? {...m, content: accumulatedReply} : m,
                  ),
                };
              }),
            );
          },
        });
      } catch (err) {
        if (controller.signal.aborted) {
          if (accumulatedReply.trim() === '') {
            accumulatedReply = isHi ? 'प्रतिक्रिया रोक दी गई।' : 'Response stopped.';
            finalErrorFlag = true;
          }
        } else {
          accumulatedReply =
            err instanceof Error
              ? err.message
              : 'Unable to reach JARVIS AI service. Please try again.';
          finalErrorFlag = true;
        }
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== currentConvoId) return c;
            return {
              ...c,
              messages: c.messages.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content: accumulatedReply,
                      error: finalErrorFlag,
                      timestamp: assistantIso,
                    }
                  : m,
              ),
            };
          }),
        );
      } finally {
        streamingMsgRef.current = null;
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsLoading(false);
      }

      // Persist finalized assistant message ONCE to Cloud Firestore (quota-efficient, duplicate-safe)
      if (shouldSyncCloud && uid && accumulatedReply.trim().length > 0) {
        await userWritePromise;
        const finalAssistantMsg: ChatMessage = {
          id: assistantMsgId,
          role: 'assistant',
          content: accumulatedReply,
          timestamp: assistantIso,
          mode,
          targetLanguage: mode === 'translate' ? targetLanguage : undefined,
          error: finalErrorFlag,
        };
        try {
          await saveAssistantMessageCloud(
            uid,
            currentConvoId,
            finalAssistantMsg,
            baseCountBeforeAssistant + 1,
            retryReplaceMsgId,
          );
          setSyncStatus('synced');
        } catch (err) {
          if (isOfflineFirestoreError(err)) {
            setSyncStatus('offline');
          } else {
            setSyncStatus('error');
          }
        }
      }
    },
    [
      activeConversationId,
      canSyncFirestore,
      conversations,
      isHi,
      isLoading,
      isOnline,
      language,
      preferences,
      setSyncStatus,
      targetLanguage,
      uid,
      user,
      view,
    ],
  );

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleRetryLast = useCallback(() => {
    if (!activeConversation) return;
    const msgs = activeConversation.messages;
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === 'user') {
        void dispatchMessage(msgs[i].content, {
          mode: msgs[i].mode ?? 'chat',
          convoId: activeConversation.id,
          retry: true,
        });
        return;
      }
    }
  }, [activeConversation, dispatchMessage]);

  const handleSaveVoiceTurn = useCallback(
    (userText: string, assistantText: string) => {
      const nowIso = new Date().toISOString();
      const aiIso = new Date(Date.now() + 1).toISOString();
      const userMsg: ChatMessage = {
        id: sanitizeDocId(createId()),
        role: 'user',
        content: userText,
        timestamp: nowIso,
        mode: 'chat',
      };
      const aiMsg: ChatMessage = {
        id: sanitizeDocId(createId()),
        role: 'assistant',
        content: assistantText,
        timestamp: aiIso,
        mode: 'chat',
      };

      const latestVoice = conversations.find((c) => c.title.startsWith('🎙 '));
      const reuseVoice =
        latestVoice && Date.now() - new Date(latestVoice.updatedAt).getTime() < 30 * 60_000;

      const targetId = reuseVoice ? latestVoice.id : sanitizeDocId(createId());
      const targetTitle = reuseVoice ? latestVoice.title : `🎙 ${buildConversationTitle(userText)}`;
      const nextCount = reuseVoice
        ? Math.max(latestVoice.messages.length, latestVoice.messageCount ?? 0) + 2
        : 2;

      setConversations((prev) => {
        if (reuseVoice) {
          return prev
            .map((c) =>
              c.id === targetId
                ? {
                    ...c,
                    updatedAt: aiIso,
                    messageCount: nextCount,
                    messages: dedupeMessages([...c.messages, userMsg, aiMsg]),
                  }
                : c,
            )
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        }
        const created: Conversation = {
          id: targetId,
          title: targetTitle,
          language,
          createdAt: nowIso,
          updatedAt: aiIso,
          messageCount: 2,
          messages: [userMsg, aiMsg],
        };
        return [created, ...prev];
      });

      if (canSyncFirestore && uid && profileReadyUidRef.current === uid) {
        void saveVoiceTurnCloud(
          uid,
          {id: targetId, title: targetTitle, language, messageCount: nextCount},
          userMsg,
          aiMsg,
          !reuseVoice,
        ).catch((err) => {
          if (isOfflineFirestoreError(err)) setSyncStatus('offline');
        });
      }
    },
    [canSyncFirestore, conversations, language, setSyncStatus, uid],
  );

  // Brief clean loading splash only while Firebase checks an existing persisted session
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#080B12] text-white flex flex-col items-center justify-center gap-4 p-6">
        <JarvisOrb size="sm" />
        <div className="inline-flex items-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00D9FF]" />
          <span>{isHi ? 'JARVIS AI लोड हो रहा है...' : 'Loading JARVIS AI...'}</span>
        </div>
      </div>
    );
  }

  if (!isEntered) {
    return (
      <AuthFlow
        language={language}
        onChangeLanguage={(code) => updatePreferences({preferredLanguage: code})}
        onContinueAsGuest={handleContinueAsGuest}
        geminiConfigured={serverStatus?.geminiConfigured ?? null}
      />
    );
  }

  const connectionLabel = !isOnline
    ? copy.aiOffline
    : serverStatus === null
      ? isHi
        ? 'जाँच...'
        : 'Checking'
      : serverStatus.geminiConfigured
        ? copy.aiReady
        : copy.aiNotConfigured;

  const sessionSubtitle = user
    ? isEmailVerified
      ? syncStatus === 'syncing'
        ? isHi
          ? 'क्लाउड सिंक जारी...'
          : 'Syncing...'
        : syncStatus === 'offline' || !isOnline
          ? isHi
            ? 'ऑफ़लाइन कैश'
            : 'Offline cache'
          : user.email || (isHi ? 'क्लाउड सिंक' : 'Cloud synced')
      : isHi
        ? 'ईमेल सत्यापन शेष'
        : 'Verify email'
    : copy.guestModeLabel;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0B101B] text-slate-900 dark:text-slate-100">
      {/* Brand header */}
      <div className="h-[60px] px-4 border-b border-slate-200/80 dark:border-white/[0.06] flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => {
            setView('dashboard');
            setActiveConversationId(null);
            setMobileSidebarOpen(false);
          }}
          className="flex items-center gap-2.5 cursor-pointer min-w-0"
        >
          <JarvisOrb size="xs" />
          <span className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            JARVIS AI
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          aria-label="Close sidebar"
          className="lg:hidden w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* New Chat + Search */}
      <div className="p-3 space-y-2.5 shrink-0">
        <button
          type="button"
          onClick={() => handleNewChat('chat')}
          className="w-full h-10 px-3.5 rounded-xl bg-[#168BFF] hover:bg-[#1E94FF] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{copy.newChat}</span>
        </button>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={copy.searchChats}
            aria-label={copy.searchChats}
            className="w-full h-9 ps-8 pe-3 rounded-lg bg-slate-100 dark:bg-[#101827] border border-transparent focus:border-[#168BFF] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Primary navigation links */}
      <nav className="px-3 pb-2 space-y-0.5 shrink-0" aria-label="Primary">
        {(
          [
            {id: 'dashboard', label: copy.navHome, icon: Home},
            {id: 'control', label: isHi ? 'फ़ोन कंट्रोल' : 'Phone Control', icon: Smartphone},
            {id: 'voice', label: isHi ? 'लाइव वॉइस' : 'Live Voice', icon: Mic},
            {id: 'chat', label: copy.navChat, icon: MessageSquareText},
            {id: 'translate', label: copy.navTranslate, icon: Languages},
            {id: 'install', label: isHi ? 'इंस्टॉल / ZIP' : 'Install / ZIP', icon: Download},
            {id: 'settings', label: copy.navSettings, icon: Settings},
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setView(item.id);
                setMobileSidebarOpen(false);
              }}
              className={`w-full h-9 px-3 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#168BFF]/12 text-[#168BFF] dark:text-[#00D9FF]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.04]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Conversation history list */}
      <div className="flex-1 min-h-0 flex flex-col border-t border-slate-200/80 dark:border-white/[0.06] mt-1">
        <div className="px-4 py-2.5 flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span>{copy.recentChats}</span>
            {canSyncFirestore && (
              <Cloud
                className={`w-3 h-3 ${
                  syncStatus === 'offline' ? 'text-amber-400' : 'text-emerald-500'
                }`}
              />
            )}
          </span>
          <span className="font-mono tabular-nums">{filteredConversations.length}</span>
        </div>

        <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-0.5">
          {filteredConversations.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-slate-400 dark:text-slate-500 leading-relaxed">
              <div>{copy.noChatsYet}</div>
              {!searchQuery && <div className="mt-1 text-[11px]">{copy.noChatsHint}</div>}
            </div>
          ) : (
            filteredConversations.map((c) => {
              const isSelected =
                c.id === activeConversationId && (view === 'chat' || view === 'translate');
              const msgCount =
                c.messages.length > 0 ? c.messages.length : (c.messageCount ?? 0);
              return (
                <div
                  key={c.id}
                  className={`group flex items-center gap-1 rounded-lg px-2.5 py-2 transition-colors ${
                    isSelected
                      ? 'bg-slate-100 dark:bg-white/[0.08] text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectConversation(c.id)}
                    className="flex-1 min-w-0 text-start cursor-pointer"
                  >
                    <div className="text-xs font-medium truncate">{c.title}</div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono tabular-nums mt-0.5">
                      {msgCount} {isHi ? 'संदेश' : 'msgs'}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTargetId(c.id)}
                    aria-label={`${copy.deleteChat}: ${c.title}`}
                    className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* User profile footer */}
      <div className="p-3 border-t border-slate-200/80 dark:border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            setView('settings');
            setMobileSidebarOpen(false);
          }}
          className="flex items-center gap-2.5 min-w-0 flex-1 rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-white/[0.04] text-start cursor-pointer"
        >
          {user?.photoURL && !avatarFailed ? (
            <img
              src={user.photoURL}
              alt={preferences.displayName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-8 h-8 rounded-full object-cover shrink-0 border border-white/10"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-[#168BFF]/15 text-[#168BFF] dark:text-[#00D9FF] flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
              {preferences.displayName}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {sessionSubtitle}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => void handleLogout()}
          title={copy.logout}
          aria-label={copy.logout}
          className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 cursor-pointer shrink-0"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div
      dir={langMeta.dir}
      className="h-[100dvh] flex flex-col bg-[#F5F7FB] text-[#0B1220] dark:bg-[#080B12] dark:text-[#F1F5F9] overflow-hidden"
    >
      <OfflineBanner language={language} />

      {/* Compact non-blocking verification banner for newly registered Email/Password accounts */}
      {user && !isEmailVerified && (
        <div
          role="status"
          className="bg-amber-500/12 border-b border-amber-400/25 text-amber-900 dark:text-amber-100 px-3 sm:px-6 py-2 text-xs flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5"
        >
          <span className="inline-flex items-center gap-1.5">
            <MailCheck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>
              {verifyBannerMsg ||
                (isHi
                  ? `क्लाउड सिंक शुरू करने के लिए ${user.email} सत्यापित करें।`
                  : `Verify ${user.email} to enable real-time Cloud Firestore sync.`)}
            </span>
          </span>
          <div className="inline-flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void resendVerificationEmail()
                  .then(() =>
                    setVerifyBannerMsg(
                      isHi ? 'सत्यापन ईमेल पुनः भेज दिया गया।' : 'Verification email resent.',
                    ),
                  )
                  .catch(() =>
                    setVerifyBannerMsg(
                      isHi ? 'कृपया कुछ समय बाद पुनः प्रयास करें।' : 'Please retry in a moment.',
                    ),
                  );
              }}
              className="underline font-medium hover:opacity-80 cursor-pointer"
            >
              {isHi ? 'पुनः भेजें' : 'Resend'}
            </button>
            <button
              type="button"
              onClick={() => {
                void refreshAuthUser().then((ok) => {
                  if (!ok) {
                    setVerifyBannerMsg(
                      isHi ? 'अभी सत्यापित नहीं हुआ है।' : 'Not verified yet — check inbox.',
                    );
                  } else {
                    setVerifyBannerMsg(null);
                  }
                });
              }}
              className="px-2.5 py-0.5 rounded-md bg-amber-500/25 hover:bg-amber-500/35 font-medium cursor-pointer"
            >
              {isHi ? 'जाँचें' : 'Refresh'}
            </button>
          </div>
        </div>
      )}

      {/* Non-blocking cloud sync notice if quota/permission error arises */}
      {cloudNotice && (
        <div
          role="status"
          className="bg-amber-500/12 border-b border-amber-400/25 text-amber-900 dark:text-amber-100 px-4 py-1.5 text-xs flex items-center justify-between gap-2"
        >
          <span className="truncate">{cloudNotice}</span>
          <button
            type="button"
            onClick={() => setCloudNotice(null)}
            aria-label="Dismiss notice"
            className="p-0.5 hover:opacity-75 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 flex relative">
        {/* Desktop left sidebar */}
        <aside className="hidden lg:block w-[272px] shrink-0 border-e border-slate-200 dark:border-white/[0.08] h-full">
          {sidebarContent}
        </aside>

        {/* Mobile slide-over sidebar */}
        {mobileSidebarOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden flex bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileSidebarOpen(false)}
          >
            <div
              className="w-[290px] max-w-[85vw] h-full shadow-2xl border-e border-slate-200 dark:border-white/10"
              onClick={(e) => e.stopPropagation()}
            >
              {sidebarContent}
            </div>
          </div>
        )}

        {/* Main center column */}
        <div className="flex-1 min-w-0 flex flex-col h-full">
          {/* Header (52px on mobile, 60px on desktop — 3 clean zones) */}
          <header className="shrink-0 h-[52px] lg:h-[60px] px-3 sm:px-6 border-b border-slate-200 dark:border-white/[0.08] bg-white/80 dark:bg-[#080B12]/85 backdrop-blur-md flex items-center justify-between gap-4">
            {/* Left: Menu trigger (mobile) + Page title */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                aria-label="Open menu"
                className="lg:hidden w-10 h-10 -ms-1 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
              <span className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate whitespace-nowrap">
                {view === 'dashboard' && 'JARVIS AI'}
                {view === 'control' && (isHi ? 'फ़ोन कंट्रोल' : 'Phone Control')}
                {view === 'voice' && (isHi ? 'लाइव वॉइस' : 'Live Voice')}
                {view === 'chat' && copy.navChat}
                {view === 'translate' && copy.navTranslate}
                {view === 'settings' && copy.navSettings}
                {view === 'install' && (isHi ? 'इंस्टॉल / ZIP' : 'Install / ZIP')}
              </span>
            </div>

            {/* Right: Cloud sync indicator, AI connection text, language selector, panel/settings action */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {/* Firebase sync icon + label on medium+ */}
              <div
                className={`hidden md:inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${
                  canSyncFirestore && firestoreStatus === 'connected' && isOnline
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : firestoreStatus === 'offline' || !isOnline
                      ? 'text-amber-600 dark:text-amber-300'
                      : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {syncStatus === 'syncing' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#168BFF] dark:text-[#00D9FF]" />
                ) : canSyncFirestore && isOnline ? (
                  <Cloud className="w-3.5 h-3.5" />
                ) : (
                  <CloudOff className="w-3.5 h-3.5" />
                )}
                <span>
                  {canSyncFirestore
                    ? syncStatus === 'syncing'
                      ? isHi
                        ? 'सिंक...'
                        : 'Syncing'
                      : isOnline
                        ? isHi
                          ? 'क्लाउड सिंक'
                          : 'Synced'
                        : isHi
                          ? 'ऑफ़लाइन'
                          : 'Offline'
                    : user
                      ? isHi
                        ? 'सत्यापन शेष'
                        : 'Unverified'
                      : isHi
                        ? 'गेस्ट'
                        : 'Guest'}
                </span>
              </div>

              <span className="hidden md:inline text-slate-300 dark:text-white/15" aria-hidden="true">
                |
              </span>

              {/* Real AI connection status */}
              <div
                className={`hidden sm:inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${
                  !isOnline || serverStatus?.geminiConfigured === false
                    ? 'text-amber-600 dark:text-amber-300'
                    : serverStatus?.geminiConfigured
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                <span>{connectionLabel}</span>
              </div>

              <span className="hidden sm:inline text-slate-300 dark:text-white/15" aria-hidden="true">
                |
              </span>

              {/* Quick language selector */}
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 h-9 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.05] cursor-pointer">
                <Globe className="w-3.5 h-3.5 text-[#168BFF] dark:text-[#00D9FF] shrink-0" />
                <span className="sr-only">Language</span>
                <select
                  value={language}
                  onChange={(e) =>
                    updatePreferences({preferredLanguage: e.target.value as LanguageCode})
                  }
                  className="bg-transparent text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer max-w-[96px]"
                >
                  {LANGUAGES.map((l) => (
                    <option
                      key={l.code}
                      value={l.code}
                      className="bg-white dark:bg-[#101827] text-slate-900 dark:text-slate-100"
                    >
                      {l.nativeName}
                    </option>
                  ))}
                </select>
              </label>

              {/* Compact install button on medium screens when right panel is closed */}
              <div className="hidden md:block xl:hidden">
                <PWAInstallButton
                  language={language}
                  onOpenGuide={() => setView('install')}
                  compact
                />
              </div>

              {/* Desktop right-panel toggle */}
              <button
                type="button"
                onClick={() => updatePreferences({showRightPanel: !preferences.showRightPanel})}
                aria-label="Toggle assistant info panel"
                title={isHi ? 'जानकारी पैनल' : 'Toggle info panel'}
                className={`hidden xl:inline-flex w-9 h-9 rounded-lg items-center justify-center transition-colors cursor-pointer ${
                  preferences.showRightPanel
                    ? 'text-[#168BFF] dark:text-[#00D9FF] bg-[#168BFF]/10'
                    : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                <PanelRight className="w-4 h-4" />
              </button>

              {/* Quick profile / settings trigger on mobile */}
              <button
                type="button"
                onClick={() => setView('settings')}
                aria-label={copy.navSettings}
                className="lg:hidden w-9 h-9 rounded-full bg-[#168BFF]/15 text-[#168BFF] dark:text-[#00D9FF] flex items-center justify-center overflow-hidden cursor-pointer"
              >
                {user?.photoURL && !avatarFailed ? (
                  <img
                    src={user.photoURL}
                    alt={preferences.displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-4 h-4" />
                )}
              </button>
            </div>
          </header>

          {/* Main scrollable view area */}
          <main className="flex-1 min-h-0 overflow-hidden pb-[58px] lg:pb-0">
            {view === 'dashboard' && (
              <DashboardHome
                language={language}
                displayName={preferences.displayName}
                draft={draft}
                onChangeDraft={setDraft}
                onSend={() => void dispatchMessage(draft, {mode: 'chat', convoId: null})}
                isLoading={isLoading}
                isOnline={isOnline}
                enterToSend={preferences.enterToSend}
                onOpenChat={() => setView('chat')}
                onOpenVoice={() => setView('voice')}
                onOpenTranslate={() => handleNewChat('translate')}
                onOpenSettings={() => setView('settings')}
                onOpenComingSoon={(id) => setComingSoonId(id)}
                geminiConfigured={serverStatus?.geminiConfigured ?? null}
              />
            )}

            {view === 'control' && (
              <PhoneControlView
                language={language}
                isOnline={isOnline}
                geminiConfigured={Boolean(serverStatus?.geminiConfigured)}
                onOpenInstall={() => setView('install')}
                onEmergencyStop={handleStop}
              />
            )}

            {view === 'voice' && (
              <LiveVoiceView
                language={language}
                displayName={preferences.displayName}
                isOnline={isOnline}
                liveVoiceReady={Boolean(
                  serverStatus?.liveVoiceReady ?? serverStatus?.geminiConfigured,
                )}
                onSaveTranscriptTurn={handleSaveVoiceTurn}
              />
            )}

            {(view === 'chat' || view === 'translate') && (
              <ChatView
                conversation={activeConversation}
                language={language}
                displayName={preferences.displayName}
                draft={draft}
                onChangeDraft={setDraft}
                onSend={() => void dispatchMessage(draft)}
                onStop={handleStop}
                onRetryLast={handleRetryLast}
                onNewChat={() => handleNewChat(view === 'translate' ? 'translate' : 'chat')}
                onRequestDelete={(id) => setDeleteTargetId(id)}
                isLoading={isLoading}
                isOnline={isOnline}
                enterToSend={preferences.enterToSend}
                mode={view === 'translate' ? 'translate' : 'chat'}
                targetLanguage={targetLanguage}
                onChangeTargetLanguage={setTargetLanguage}
                onOpenVoiceRoadmap={() => setView('voice')}
              />
            )}

            {view === 'settings' && (
              <div className="h-full overflow-y-auto">
                <SettingsView
                  preferences={preferences}
                  onUpdatePreferences={updatePreferences}
                  conversationCount={conversations.length}
                  messageCount={totalMessageCount}
                  localGuestCount={localGuestCount}
                  onSyncLocalChatsToCloud={handleSyncLocalChatsToCloud}
                  onExportConversations={handleExportConversations}
                  onRequestClearConversations={() => setClearAllConfirmOpen(true)}
                  onLogout={() => void handleLogout()}
                  serverStatus={serverStatus}
                />
              </div>
            )}

            {view === 'install' && (
              <div className="h-full overflow-y-auto">
                <PWAInstallView language={language} />
              </div>
            )}
          </main>
        </div>

        {/* Desktop right-side assistant info panel */}
        {preferences.showRightPanel && (
          <RightInfoPanel
            language={language}
            displayName={preferences.displayName}
            serverStatus={serverStatus}
            isOnline={isOnline}
            conversationCount={conversations.length}
            onClose={() => updatePreferences({showRightPanel: false})}
            onOpenInstallGuide={() => setView('install')}
            onOpenComingSoon={(id) => setComingSoonId(id)}
          />
        )}
      </div>

      {/* Mobile compact bottom navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[56px] pb-safe bg-white/95 dark:bg-[#0B101B]/95 backdrop-blur-md border-t border-slate-200 dark:border-white/[0.08] grid grid-cols-5 items-center"
      >
        {(
          [
            {id: 'dashboard', label: copy.navHome, icon: Home},
            {id: 'control', label: isHi ? 'कंट्रोल' : 'Control', icon: Smartphone},
            {id: 'voice', label: isHi ? 'वॉइस' : 'Voice', icon: Mic},
            {id: 'chat', label: copy.navChat, icon: MessageSquareText},
            {id: 'install', label: 'ZIP', icon: Download},
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = view === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active
                  ? 'text-[#168BFF] dark:text-[#00D9FF]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-[19px] h-[19px]" />
              <span className="text-[10px] font-medium leading-none truncate max-w-[72px]">
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Modals & confirmations */}
      <ComingSoonModal
        feature={comingSoonId ? COMING_SOON_FEATURES[comingSoonId] : null}
        language={language}
        onClose={() => setComingSoonId(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title={copy.deleteConfirmTitle}
        body={copy.deleteConfirmBody}
        confirmLabel={copy.confirmDelete}
        cancelLabel={copy.cancel}
        onConfirm={() => void handleConfirmDeleteConversation()}
        onCancel={() => setDeleteTargetId(null)}
      />

      <ConfirmDialog
        open={clearAllConfirmOpen}
        title={
          canSyncFirestore
            ? isHi
              ? 'क्या सभी क्लाउड चैट हटाएं?'
              : 'Clear all cloud conversations?'
            : isHi
              ? 'क्या सभी लोकल चैट हटाएं?'
              : 'Clear all local conversations?'
        }
        body={
          canSyncFirestore
            ? isHi
              ? 'आपके Firebase अकाउंट में सहेजी गई सभी बातचीत और संदेश स्थायी रूप से हटा दिए जाएंगे।'
              : 'All conversations and messages saved in your Cloud Firestore account will be permanently deleted.'
            : isHi
              ? 'इस डिवाइस में सहेजी गई सभी बातचीत और संदेश स्थायी रूप से हटा दिए जाएंगे।'
              : 'All saved conversations and messages on this device will be permanently deleted.'
        }
        confirmLabel={isHi ? 'हाँ, सभी हटाएं' : 'Clear all'}
        cancelLabel={copy.cancel}
        onConfirm={() => void handleConfirmClearAll()}
        onCancel={() => setClearAllConfirmOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <FirebaseProvider>
        <JarvisWorkspace />
      </FirebaseProvider>
    </AppErrorBoundary>
  );
}
