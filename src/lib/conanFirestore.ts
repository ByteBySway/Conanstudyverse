import { deleteUser, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  ConanBoard,
  ConanClassLevel,
  ConanConversation,
  ConanMessage,
  ConanModelId,
  ConanProfile,
  ConanTheme,
} from '../types/conan';
import { OperationType, db, handleFirestoreError } from './firebaseClient';

const PROFILES_COLLECTION = 'conan_profiles';
const CONVERSATIONS_COLLECTION = 'conan_conversations';

function makeSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 120);
}

function clampString(val: string, maxLen: number, fallback = ''): string {
  const cleaned = val.trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

function normalizeModelId(val: unknown): ConanModelId {
  return val === 'gemini-3.1-flash-lite' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';
}

export async function ensureConanProfile(
  user: User,
  overrides?: Partial<{
    displayName: string;
    selectedClass: ConanClassLevel;
    board: ConanBoard;
  }>,
): Promise<ConanProfile> {
  const profilePath = `${PROFILES_COLLECTION}/${user.uid}`;
  const ref = doc(db, PROFILES_COLLECTION, user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as ConanProfile;
      return {
        ...data,
        preferredModel: normalizeModelId(data.preferredModel),
      };
    }

    const email = clampString(user.email || `${user.uid}@student.local`, 120);
    const fallbackName = email.split('@')[0] || 'Student';
    const profile: ConanProfile = {
      uid: user.uid,
      displayName: clampString(
        overrides?.displayName || user.displayName || fallbackName,
        80,
        'Student',
      ),
      email,
      selectedClass: overrides?.selectedClass || 'Class 10',
      board: overrides?.board || 'CBSE',
      themePreference: 'midnight',
      preferredModel: 'gemini-4-hydrogen',
    };

    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, profilePath);
  }
}

export function subscribeConanProfile(
  uid: string,
  onData: (profile: ConanProfile | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const profilePath = `${PROFILES_COLLECTION}/${uid}`;
  const ref = doc(db, PROFILES_COLLECTION, uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const raw = snap.data() as ConanProfile;
      onData({
        ...raw,
        preferredModel: normalizeModelId(raw.preferredModel),
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, profilePath);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function updateConanProfile(
  uid: string,
  patch: Partial<{
    displayName: string;
    selectedClass: ConanClassLevel;
    board: ConanBoard;
    themePreference: ConanTheme;
    preferredModel: ConanModelId;
  }>,
): Promise<void> {
  const profilePath = `${PROFILES_COLLECTION}/${uid}`;
  const ref = doc(db, PROFILES_COLLECTION, uid);
  const sanitized: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof patch.displayName === 'string') {
    sanitized.displayName = clampString(patch.displayName, 80, 'Student');
  }
  if (patch.selectedClass) sanitized.selectedClass = patch.selectedClass;
  if (patch.board) sanitized.board = patch.board;
  if (patch.themePreference) sanitized.themePreference = patch.themePreference;
  if (patch.preferredModel) sanitized.preferredModel = normalizeModelId(patch.preferredModel);

  try {
    await updateDoc(ref, sanitized);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, profilePath);
  }
}

export function subscribeUserConversations(
  uid: string,
  onData: (items: ConanConversation[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const colRef = collection(db, CONVERSATIONS_COLLECTION);
  const q = query(colRef, where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as ConanConversation);
      list.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, CONVERSATIONS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeConversationMessages(
  uid: string,
  conversationId: string,
  onData: (items: ConanMessage[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const messagesPath = `${CONVERSATIONS_COLLECTION}/${conversationId}/messages`;
  const colRef = collection(db, CONVERSATIONS_COLLECTION, conversationId, 'messages');
  const q = query(
    colRef,
    where('userId', '==', uid),
    where('conversationId', '==', conversationId),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as ConanMessage);
      list.sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, messagesPath);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function createConversationWithUserMessage(params: {
  uid: string;
  userText: string;
  selectedClass: string;
  model: string;
  attachmentName?: string;
}): Promise<{ conversation: ConanConversation; userMessage: ConanMessage }> {
  const conversationId = makeSafeId('conv');
  const messageId = makeSafeId('msg');
  const nowIso = new Date().toISOString();
  const titleSeed = params.userText.replace(/\s+/g, ' ').trim();
  const title = clampString(
    titleSeed.length > 56 ? `${titleSeed.slice(0, 53)}...` : titleSeed,
    120,
    'New Study Session',
  );
  const preview = clampString(titleSeed, 220, 'New Study Session');
  const content = clampString(params.userText, 25000, 'Question');

  const conversation: ConanConversation = {
    id: conversationId,
    userId: params.uid,
    title,
    lastMessagePreview: preview,
    messageCount: 1,
    selectedClass: clampString(params.selectedClass, 40, 'Class 10'),
    model: clampString(params.model, 64, 'gemini-4-hydrogen'),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  const userMessage: ConanMessage = {
    id: messageId,
    conversationId,
    userId: params.uid,
    role: 'user',
    content,
    model: '',
    attachmentName: clampString(params.attachmentName || '', 160),
    createdAtIso: nowIso,
  };

  const convRef = doc(db, CONVERSATIONS_COLLECTION, conversationId);
  const msgRef = doc(db, CONVERSATIONS_COLLECTION, conversationId, 'messages', messageId);

  try {
    const batch = writeBatch(db);
    batch.set(convRef, {
      ...conversation,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(msgRef, {
      ...userMessage,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { conversation, userMessage };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${CONVERSATIONS_COLLECTION}/${conversationId}`);
  }
}

export async function appendMessageToConversation(params: {
  uid: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  model: string;
  selectedClass: string;
  nextMessageCount: number;
  attachmentName?: string;
}): Promise<ConanMessage> {
  const messageId = makeSafeId('msg');
  const nowIso = new Date().toISOString();
  const cleanContent = clampString(params.content, 25000, 'Response');
  const preview = clampString(cleanContent.replace(/\s+/g, ' '), 220, 'Study note');

  const message: ConanMessage = {
    id: messageId,
    conversationId: params.conversationId,
    userId: params.uid,
    role: params.role,
    content: cleanContent,
    model: clampString(params.model, 64),
    attachmentName: clampString(params.attachmentName || '', 160),
    createdAtIso: nowIso,
  };

  const convRef = doc(db, CONVERSATIONS_COLLECTION, params.conversationId);
  const msgRef = doc(
    db,
    CONVERSATIONS_COLLECTION,
    params.conversationId,
    'messages',
    messageId,
  );

  try {
    const batch = writeBatch(db);
    batch.set(msgRef, {
      ...message,
      createdAt: serverTimestamp(),
    });
    batch.update(convRef, {
      lastMessagePreview: preview,
      messageCount: Math.min(Math.max(params.nextMessageCount, 1), 1000),
      selectedClass: clampString(params.selectedClass, 40, 'Class 10'),
      model: clampString(params.model, 64, 'gemini-4-hydrogen'),
      updatedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return message;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `${CONVERSATIONS_COLLECTION}/${params.conversationId}/messages/${messageId}`,
    );
  }
}

export async function deleteConversationMessage(
  conversationId: string,
  messageId: string,
): Promise<void> {
  const msgPath = `${CONVERSATIONS_COLLECTION}/${conversationId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, CONVERSATIONS_COLLECTION, conversationId, 'messages', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, msgPath);
  }
}

export async function renameConversation(
  conversationId: string,
  nextTitle: string,
): Promise<void> {
  const convPath = `${CONVERSATIONS_COLLECTION}/${conversationId}`;
  const clean = clampString(nextTitle, 120, 'Untitled Session');
  try {
    await updateDoc(doc(db, CONVERSATIONS_COLLECTION, conversationId), {
      title: clean,
      updatedAtIso: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, convPath);
  }
}

export async function deleteConversation(uid: string, conversationId: string): Promise<void> {
  const convPath = `${CONVERSATIONS_COLLECTION}/${conversationId}`;
  try {
    const msgsQuery = query(
      collection(db, CONVERSATIONS_COLLECTION, conversationId, 'messages'),
      where('userId', '==', uid),
      where('conversationId', '==', conversationId),
    );
    const msgsSnap = await getDocs(msgsQuery);
    const batch = writeBatch(db);
    for (const d of msgsSnap.docs) {
      batch.delete(d.ref);
    }
    batch.delete(doc(db, CONVERSATIONS_COLLECTION, conversationId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, convPath);
  }
}

export async function deleteAllUserConversations(uid: string): Promise<void> {
  try {
    const convSnap = await getDocs(
      query(collection(db, CONVERSATIONS_COLLECTION), where('userId', '==', uid)),
    );
    for (const convDoc of convSnap.docs) {
      await deleteConversation(uid, convDoc.id);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, CONVERSATIONS_COLLECTION);
  }
}

export async function deleteUserAccountAndData(user: User): Promise<void> {
  await deleteAllUserConversations(user.uid);
  const profilePath = `${PROFILES_COLLECTION}/${user.uid}`;
  try {
    await deleteDoc(doc(db, PROFILES_COLLECTION, user.uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, profilePath);
  }
  await deleteUser(user);
}
