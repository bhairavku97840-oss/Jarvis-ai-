import type {User as FirebaseUser} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {ChatMessage, Conversation, LanguageCode, ThemeMode, UserPreferences} from '../types';
import {db, handleFirestoreError, OperationType} from '../firebase';

// Exact validation constants synchronized with firebase-blueprint.json & firestore.rules
const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const MAX_ID_LENGTH = 128;
const MAX_DISPLAY_NAME_LENGTH = 60;
const MAX_EMAIL_LENGTH = 254;
const MAX_PHOTO_URL_LENGTH = 500;
const MAX_TITLE_LENGTH = 120;
const MAX_MESSAGE_CONTENT_LENGTH = 32000;
const MAX_MESSAGE_COUNT = 5000;
const MAX_CONVERSATIONS_QUERY = 50;
const MAX_MESSAGES_QUERY = 150;

const VALID_LANGUAGES = new Set<LanguageCode>([
  'hi',
  'en',
  'ur',
  'bn',
  'ta',
  'te',
  'mr',
  'gu',
  'pa',
  'ml',
  'kn',
  'fr',
  'es',
  'ar',
  'de',
  'ja',
  'pt',
]);

export function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, MAX_ID_LENGTH);
  if (cleaned && ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return `id_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function sanitizeLanguage(code: unknown): LanguageCode {
  if (typeof code === 'string' && VALID_LANGUAGES.has(code as LanguageCode)) {
    return code as LanguageCode;
  }
  return 'hi';
}

function sanitizeTargetLanguage(code: unknown): string {
  if (typeof code === 'string' && VALID_LANGUAGES.has(code as LanguageCode)) {
    return code;
  }
  return '';
}

function sanitizeTheme(theme: unknown): ThemeMode {
  return theme === 'light' ? 'light' : 'dark';
}

function sanitizeDisplayName(name: unknown, fallback = 'JARVIS User'): string {
  if (typeof name === 'string') {
    const trimmed = name.trim().slice(0, MAX_DISPLAY_NAME_LENGTH);
    if (trimmed.length >= 1) return trimmed;
  }
  return fallback.slice(0, MAX_DISPLAY_NAME_LENGTH);
}

function sanitizePhotoUrl(url: unknown): string {
  if (typeof url === 'string') {
    const trimmed = url.trim();
    if (trimmed.startsWith('https://') && trimmed.length <= MAX_PHOTO_URL_LENGTH) {
      return trimmed;
    }
  }
  return '';
}

function sanitizeTitle(title: unknown): string {
  if (typeof title === 'string') {
    const trimmed = title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_LENGTH);
    if (trimmed.length >= 1) return trimmed;
  }
  return 'New conversation';
}

function sanitizeContent(content: unknown): string {
  if (typeof content === 'string') {
    const trimmed = content.slice(0, MAX_MESSAGE_CONTENT_LENGTH);
    if (trimmed.length >= 1) return trimmed;
  }
  return ' ';
}

function clampMessageCount(count: number): number {
  if (!Number.isFinite(count)) return 0;
  return Math.max(0, Math.min(MAX_MESSAGE_COUNT, Math.trunc(count)));
}

function toIsoString(val: unknown, fallback?: string): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as {toDate: unknown}).toDate === 'function'
  ) {
    try {
      return (val as {toDate: () => Date}).toDate().toISOString();
    } catch {
      // fall through
    }
  }
  if (typeof val === 'string' && val.trim()) {
    return val.trim().slice(0, 40);
  }
  return fallback ?? new Date().toISOString();
}

export interface CloudConversationHeader {
  id: string;
  title: string;
  language: LanguageCode;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * Ensures /users/{uid} exists for a verified user and returns hydrated cloud preferences.
 */
export async function ensureUserProfileCloud(
  user: FirebaseUser,
  localPrefs: UserPreferences,
): Promise<UserPreferences> {
  if (!db) return localPrefs;
  const uid = sanitizeDocId(user.uid);
  const email = (user.email ?? '').trim().slice(0, MAX_EMAIL_LENGTH);
  if (!email) return localPrefs;

  const profilePath = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const displayName = sanitizeDisplayName(
        user.displayName ||
          (localPrefs.displayName !== 'Guest User' ? localPrefs.displayName : email.split('@')[0]),
      );
      const photoURL = sanitizePhotoUrl(user.photoURL);
      const preferredLanguage = sanitizeLanguage(localPrefs.preferredLanguage);
      const theme = sanitizeTheme(localPrefs.theme);

      await setDoc(ref, {
        uid,
        displayName,
        email,
        photoURL,
        preferredLanguage,
        theme,
        notificationsEnabled: Boolean(localPrefs.notificationsEnabled),
        saveLocalHistory: Boolean(localPrefs.saveLocalHistory),
        enterToSend: Boolean(localPrefs.enterToSend),
        showRightPanel: Boolean(localPrefs.showRightPanel),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        ...localPrefs,
        displayName,
        preferredLanguage,
        theme,
        updatedAt: new Date().toISOString(),
      };
    }

    const data = snap.data();
    const existingDisplayName = sanitizeDisplayName(data.displayName, email.split('@')[0] || 'JARVIS User');
    const authPhoto = sanitizePhotoUrl(user.photoURL);
    const existingPhoto = sanitizePhotoUrl(data.photoURL);
    const existingEmail = typeof data.email === 'string' ? data.email : '';

    // Sync changed auth identity fields using the exact allowlisted action branch
    if (existingEmail !== email || (authPhoto && existingPhoto !== authPhoto)) {
      await updateDoc(ref, {
        displayName: existingDisplayName,
        photoURL: authPhoto || existingPhoto,
        email,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      displayName: existingDisplayName,
      preferredLanguage: sanitizeLanguage(data.preferredLanguage),
      theme: sanitizeTheme(data.theme),
      notificationsEnabled: Boolean(data.notificationsEnabled),
      saveLocalHistory:
        data.saveLocalHistory === undefined ? true : Boolean(data.saveLocalHistory),
      enterToSend: data.enterToSend === undefined ? true : Boolean(data.enterToSend),
      showRightPanel: data.showRightPanel === undefined ? true : Boolean(data.showRightPanel),
      updatedAt: toIsoString(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
}

/**
 * Targeted preference update matching the allowlisted preference action branch in firestore.rules.
 */
export async function saveUserPreferencesCloud(
  uid: string,
  prefs: UserPreferences,
): Promise<void> {
  if (!db) return;
  const safeUid = sanitizeDocId(uid);
  const profilePath = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);

  try {
    await updateDoc(ref, {
      displayName: sanitizeDisplayName(prefs.displayName),
      preferredLanguage: sanitizeLanguage(prefs.preferredLanguage),
      theme: sanitizeTheme(prefs.theme),
      notificationsEnabled: Boolean(prefs.notificationsEnabled),
      saveLocalHistory: Boolean(prefs.saveLocalHistory),
      enterToSend: Boolean(prefs.enterToSend),
      showRightPanel: Boolean(prefs.showRightPanel),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, profilePath);
  }
}

/**
 * Real-time subscription to a verified user's conversation headers (bounded by limit, sorted client-side
 * so no composite index is required).
 */
export function subscribeUserConversations(
  uid: string,
  onData: (headers: CloudConversationHeader[], fromCache: boolean) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  if (!db) return () => {};
  const safeUid = sanitizeDocId(uid);
  const colPath = `users/${safeUid}/conversations`;
  const q = query(
    collection(db, 'users', safeUid, 'conversations'),
    where('ownerId', '==', safeUid),
    limit(MAX_CONVERSATIONS_QUERY),
  );

  return onSnapshot(
    q,
    {includeMetadataChanges: true},
    (snapshot) => {
      const seen = new Set<string>();
      const headers: CloudConversationHeader[] = [];

      for (const docSnap of snapshot.docs) {
        const d = docSnap.data();
        const id = sanitizeDocId(typeof d.id === 'string' ? d.id : docSnap.id);
        if (seen.has(id)) continue;
        seen.add(id);

        headers.push({
          id,
          title: sanitizeTitle(d.title),
          language: sanitizeLanguage(d.language),
          messageCount: clampMessageCount(Number(d.messageCount ?? 0)),
          createdAt: toIsoString(d.createdAt),
          updatedAt: toIsoString(d.updatedAt),
        });
      }

      headers.sort((a, b) => {
        const cmp = b.updatedAt.localeCompare(a.updatedAt);
        return cmp !== 0 ? cmp : b.id.localeCompare(a.id);
      });

      onData(headers, snapshot.metadata.fromCache);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, colPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

/**
 * Real-time subscription to messages inside the currently active conversation.
 * Deduplicates strictly by deterministic document ID.
 */
export function subscribeConversationMessages(
  uid: string,
  conversationId: string,
  onData: (messages: ChatMessage[], fromCache: boolean) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  if (!db) return () => {};
  const safeUid = sanitizeDocId(uid);
  const safeConvoId = sanitizeDocId(conversationId);
  const colPath = `users/${safeUid}/conversations/${safeConvoId}/messages`;

  const q = query(
    collection(db, 'users', safeUid, 'conversations', safeConvoId, 'messages'),
    where('ownerId', '==', safeUid),
    where('conversationId', '==', safeConvoId),
    limit(MAX_MESSAGES_QUERY),
  );

  return onSnapshot(
    q,
    {includeMetadataChanges: true},
    (snapshot) => {
      const dedup = new Map<string, ChatMessage>();

      for (const docSnap of snapshot.docs) {
        const d = docSnap.data();
        const id = sanitizeDocId(typeof d.id === 'string' ? d.id : docSnap.id);
        const targetLang = sanitizeTargetLanguage(d.targetLanguage);
        const mode = d.mode === 'translate' ? 'translate' : 'chat';
        const role = d.role === 'assistant' ? 'assistant' : 'user';

        dedup.set(id, {
          id,
          role,
          content: typeof d.content === 'string' ? d.content : '',
          timestamp: toIsoString(d.clientTimestamp, toIsoString(d.createdAt)),
          mode,
          targetLanguage: targetLang ? (targetLang as LanguageCode) : undefined,
          error: Boolean(d.error),
        });
      }

      const list = Array.from(dedup.values()).sort((a, b) => {
        const cmp = a.timestamp.localeCompare(b.timestamp);
        if (cmp !== 0) return cmp;
        if (a.role !== b.role) return a.role === 'user' ? -1 : 1;
        return a.id.localeCompare(b.id);
      });

      onData(list, snapshot.metadata.fromCache);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, colPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

/**
 * Atomically creates a new conversation header and its first user message.
 */
export async function createConversationWithUserMessageCloud(
  uid: string,
  conversation: {id: string; title: string; language: LanguageCode},
  userMsg: ChatMessage,
): Promise<void> {
  if (!db) return;
  const safeUid = sanitizeDocId(uid);
  const safeConvoId = sanitizeDocId(conversation.id);
  const safeMsgId = sanitizeDocId(userMsg.id);
  const convoPath = `users/${safeUid}/conversations/${safeConvoId}`;

  try {
    const batch = writeBatch(db);
    const convoRef = doc(db, 'users', safeUid, 'conversations', safeConvoId);
    const msgRef = doc(db, 'users', safeUid, 'conversations', safeConvoId, 'messages', safeMsgId);

    batch.set(convoRef, {
      id: safeConvoId,
      ownerId: safeUid,
      title: sanitizeTitle(conversation.title),
      language: sanitizeLanguage(conversation.language),
      messageCount: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(msgRef, {
      id: safeMsgId,
      conversationId: safeConvoId,
      ownerId: safeUid,
      role: 'user',
      content: sanitizeContent(userMsg.content),
      mode: userMsg.mode === 'translate' ? 'translate' : 'chat',
      targetLanguage: sanitizeTargetLanguage(userMsg.targetLanguage),
      error: false,
      clientTimestamp: userMsg.timestamp.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, convoPath);
  }
}

/**
 * Atomically appends a user message to an existing conversation.
 */
export async function appendUserMessageCloud(
  uid: string,
  conversationId: string,
  userMsg: ChatMessage,
  nextMessageCount: number,
): Promise<void> {
  if (!db) return;
  const safeUid = sanitizeDocId(uid);
  const safeConvoId = sanitizeDocId(conversationId);
  const safeMsgId = sanitizeDocId(userMsg.id);
  const msgPath = `users/${safeUid}/conversations/${safeConvoId}/messages/${safeMsgId}`;

  try {
    const batch = writeBatch(db);
    const convoRef = doc(db, 'users', safeUid, 'conversations', safeConvoId);
    const msgRef = doc(db, 'users', safeUid, 'conversations', safeConvoId, 'messages', safeMsgId);

    batch.set(msgRef, {
      id: safeMsgId,
      conversationId: safeConvoId,
      ownerId: safeUid,
      role: 'user',
      content: sanitizeContent(userMsg.content),
      mode: userMsg.mode === 'translate' ? 'translate' : 'chat',
      targetLanguage: sanitizeTargetLanguage(userMsg.targetLanguage),
      error: false,
      clientTimestamp: userMsg.timestamp.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(convoRef, {
      messageCount: clampMessageCount(nextMessageCount),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, msgPath);
  }
}

/**
 * Persists a finalized assistant message once streaming finishes (never writes per token chunk).
 * When replacing a retried message, updates in place using deterministic ID to avoid duplicates.
 */
export async function saveAssistantMessageCloud(
  uid: string,
  conversationId: string,
  assistantMsg: ChatMessage,
  nextMessageCount: number,
  replaceExistingId?: string,
): Promise<void> {
  if (!db) return;
  const safeUid = sanitizeDocId(uid);
  const safeConvoId = sanitizeDocId(conversationId);
  const targetMsgId = sanitizeDocId(replaceExistingId || assistantMsg.id);
  const msgPath = `users/${safeUid}/conversations/${safeConvoId}/messages/${targetMsgId}`;

  try {
    const batch = writeBatch(db);
    const convoRef = doc(db, 'users', safeUid, 'conversations', safeConvoId);
    const msgRef = doc(db, 'users', safeUid, 'conversations', safeConvoId, 'messages', targetMsgId);

    if (replaceExistingId) {
      const existingSnap = await getDoc(msgRef);
      if (existingSnap.exists()) {
        batch.update(msgRef, {
          content: sanitizeContent(assistantMsg.content),
          error: Boolean(assistantMsg.error),
          updatedAt: serverTimestamp(),
        });
        batch.update(convoRef, {
          messageCount: clampMessageCount(nextMessageCount),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        return;
      }
    }

    batch.set(msgRef, {
      id: targetMsgId,
      conversationId: safeConvoId,
      ownerId: safeUid,
      role: 'assistant',
      content: sanitizeContent(assistantMsg.content),
      mode: assistantMsg.mode === 'translate' ? 'translate' : 'chat',
      targetLanguage: sanitizeTargetLanguage(assistantMsg.targetLanguage),
      error: Boolean(assistantMsg.error),
      clientTimestamp: assistantMsg.timestamp.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(convoRef, {
      messageCount: clampMessageCount(nextMessageCount),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, msgPath);
  }
}

/**
 * Saves a live voice transcript turn pair atomically.
 */
export async function saveVoiceTurnCloud(
  uid: string,
  conversation: {id: string; title: string; language: LanguageCode; messageCount: number},
  userMsg: ChatMessage,
  assistantMsg: ChatMessage,
  isNewConversation: boolean,
): Promise<void> {
  if (!db) return;
  const safeUid = sanitizeDocId(uid);
  const safeConvoId = sanitizeDocId(conversation.id);
  const safeUserId = sanitizeDocId(userMsg.id);
  const safeAiId = sanitizeDocId(assistantMsg.id);
  const convoPath = `users/${safeUid}/conversations/${safeConvoId}`;

  try {
    const batch = writeBatch(db);
    const convoRef = doc(db, 'users', safeUid, 'conversations', safeConvoId);

    if (isNewConversation) {
      batch.set(convoRef, {
        id: safeConvoId,
        ownerId: safeUid,
        title: sanitizeTitle(conversation.title),
        language: sanitizeLanguage(conversation.language),
        messageCount: 2,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(convoRef, {
        messageCount: clampMessageCount(conversation.messageCount),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'users', safeUid, 'conversations', safeConvoId, 'messages', safeUserId), {
      id: safeUserId,
      conversationId: safeConvoId,
      ownerId: safeUid,
      role: 'user',
      content: sanitizeContent(userMsg.content),
      mode: 'chat',
      targetLanguage: '',
      error: false,
      clientTimestamp: userMsg.timestamp.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', safeUid, 'conversations', safeConvoId, 'messages', safeAiId), {
      id: safeAiId,
      conversationId: safeConvoId,
      ownerId: safeUid,
      role: 'assistant',
      content: sanitizeContent(assistantMsg.content),
      mode: 'chat',
      targetLanguage: '',
      error: false,
      clientTimestamp: assistantMsg.timestamp.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, convoPath);
  }
}

/**
 * Deletes a single conversation and all of its subcollection messages in safe batches.
 */
export async function deleteConversationCloud(uid: string, conversationId: string): Promise<void> {
  if (!db) return;
  const safeUid = sanitizeDocId(uid);
  const safeConvoId = sanitizeDocId(conversationId);
  const convoPath = `users/${safeUid}/conversations/${safeConvoId}`;

  try {
    const msgsQuery = query(
      collection(db, 'users', safeUid, 'conversations', safeConvoId, 'messages'),
      where('ownerId', '==', safeUid),
      where('conversationId', '==', safeConvoId),
      limit(450),
    );
    const msgsSnap = await getDocs(msgsQuery);

    const batch = writeBatch(db);
    for (const msgDoc of msgsSnap.docs) {
      batch.delete(msgDoc.ref);
    }
    batch.delete(doc(db, 'users', safeUid, 'conversations', safeConvoId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, convoPath);
  }
}

/**
 * Deletes all conversations for the signed-in user.
 */
export async function clearAllConversationsCloud(uid: string): Promise<void> {
  if (!db) return;
  const safeUid = sanitizeDocId(uid);
  const colPath = `users/${safeUid}/conversations`;

  try {
    const convosSnap = await getDocs(
      query(
        collection(db, 'users', safeUid, 'conversations'),
        where('ownerId', '==', safeUid),
        limit(MAX_CONVERSATIONS_QUERY),
      ),
    );
    for (const cDoc of convosSnap.docs) {
      await deleteConversationCloud(safeUid, cDoc.id);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, colPath);
  }
}

/**
 * Idempotently uploads local guest conversations to the signed-in user's Firestore space.
 * Deterministic doc IDs prevent duplicates across retries.
 */
export async function uploadLocalConversationsToCloud(
  uid: string,
  localConversations: Conversation[],
): Promise<number> {
  if (!db || localConversations.length === 0) return 0;
  const safeUid = sanitizeDocId(uid);
  let uploadedCount = 0;

  for (const convo of localConversations.slice(0, 20)) {
    const safeConvoId = sanitizeDocId(convo.id);
    const convoRef = doc(db, 'users', safeUid, 'conversations', safeConvoId);
    const convoPath = `users/${safeUid}/conversations/${safeConvoId}`;

    try {
      const existingConvo = await getDoc(convoRef);
      if (existingConvo.exists()) {
        // Already synced previously — skip to prevent duplicate writes
        continue;
      }
      const validMessages = convo.messages.filter((m) => m.content.trim().length > 0).slice(-80);
      const batch = writeBatch(db);
      batch.set(convoRef, {
        id: safeConvoId,
        ownerId: safeUid,
        title: sanitizeTitle(convo.title),
        language: sanitizeLanguage(convo.language),
        messageCount: clampMessageCount(validMessages.length),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const seenMsgIds = new Set<string>();
      for (const m of validMessages) {
        const safeMsgId = sanitizeDocId(m.id);
        if (seenMsgIds.has(safeMsgId)) continue;
        seenMsgIds.add(safeMsgId);
        batch.set(
          doc(db, 'users', safeUid, 'conversations', safeConvoId, 'messages', safeMsgId),
          {
            id: safeMsgId,
            conversationId: safeConvoId,
            ownerId: safeUid,
            role: m.role === 'assistant' ? 'assistant' : 'user',
            content: sanitizeContent(m.content),
            mode: m.mode === 'translate' ? 'translate' : 'chat',
            targetLanguage: sanitizeTargetLanguage(m.targetLanguage),
            error: Boolean(m.error),
            clientTimestamp: (m.timestamp || new Date().toISOString()).slice(0, 40),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        );
      }

      await batch.commit();
      uploadedCount += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, convoPath);
    }
  }

  return uploadedCount;
}

/**
 * Fetches full messages for all user conversations for JSON export.
 */
export async function fetchAllMessagesForExport(
  uid: string,
  conversations: Conversation[],
): Promise<Conversation[]> {
  if (!db) return conversations;
  const safeUid = sanitizeDocId(uid);
  const result: Conversation[] = [];

  for (const c of conversations) {
    if (c.messages.length > 0) {
      result.push(c);
      continue;
    }
    const safeConvoId = sanitizeDocId(c.id);
    const colPath = `users/${safeUid}/conversations/${safeConvoId}/messages`;
    try {
      const snap = await getDocs(
        query(
          collection(db, 'users', safeUid, 'conversations', safeConvoId, 'messages'),
          where('ownerId', '==', safeUid),
          where('conversationId', '==', safeConvoId),
          limit(MAX_MESSAGES_QUERY),
        ),
      );
      const msgs: ChatMessage[] = snap.docs
        .map((d) => {
          const v = d.data();
          const tl = sanitizeTargetLanguage(v.targetLanguage);
          return {
            id: sanitizeDocId(typeof v.id === 'string' ? v.id : d.id),
            role: (v.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
            content: typeof v.content === 'string' ? v.content : '',
            timestamp: toIsoString(v.clientTimestamp, toIsoString(v.createdAt)),
            mode: (v.mode === 'translate' ? 'translate' : 'chat') as 'chat' | 'translate',
            targetLanguage: tl ? (tl as LanguageCode) : undefined,
            error: Boolean(v.error),
          };
        })
        .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
      result.push({...c, messages: msgs});
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  }

  return result;
}
