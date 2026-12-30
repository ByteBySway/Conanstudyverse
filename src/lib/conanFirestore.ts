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
  ConanAiUsageLog,
  ConanBillingAccount,
  ConanBoard,
  ConanClassLevel,
  ConanConversation,
  ConanMessage,
  ConanPaymentTransaction,
  ConanProfile,
  ConanProfileStoredModelId,
  ConanTheme,
  PlanTierId,
} from '../types/conan';
import { OperationType, db, handleFirestoreError } from './firebaseClient';

const PROFILES_COLLECTION = 'conan_profiles';
const CONVERSATIONS_COLLECTION = 'conan_conversations';
const BILLING_ACCOUNTS_COLLECTION = 'conan_billing_accounts';
const PAYMENT_TRANSACTIONS_COLLECTION = 'conan_payment_transactions';
const AI_USAGE_LOGS_COLLECTION = 'conan_ai_usage_logs';

export function createOptimisticId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 120);
}

function makeSafeId(prefix: string): string {
  return createOptimisticId(prefix);
}

function clampString(val: string, maxLen: number, fallback = ''): string {
  const cleaned = val.trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

const VALID_STORED_MODELS = new Set<ConanProfileStoredModelId>([
  'conan-auto',
  'conan-flash',
  'conan-smart',
  'conan-pro',
  'conan-research',
  'conan-vision',
  'conan-neuro',
  'conan-creative',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
]);

function normalizeModelId(val: unknown): ConanProfileStoredModelId {
  if (typeof val === 'string' && VALID_STORED_MODELS.has(val as ConanProfileStoredModelId)) {
    return val as ConanProfileStoredModelId;
  }
  return 'conan-auto';
}

function isTransientOfflineError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return msg.includes('client is offline') || msg.includes('unavailable');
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
  let snap;
  try {
    try {
      snap = await getDoc(ref);
    } catch (readErr) {
      if (!isTransientOfflineError(readErr)) throw readErr;
      await new Promise((resolve) => setTimeout(resolve, 1500));
      snap = await getDoc(ref);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, profilePath);
  }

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
    preferredModel: 'conan-auto',
  };

  try {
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
    photoUrl: string;
    selectedClass: ConanClassLevel;
    board: ConanBoard;
    themePreference: ConanTheme;
    preferredModel: ConanProfileStoredModelId;
  }>,
): Promise<void> {
  const profilePath = `${PROFILES_COLLECTION}/${uid}`;
  const ref = doc(db, PROFILES_COLLECTION, uid);
  const sanitized: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof patch.displayName === 'string') {
    sanitized.displayName = clampString(patch.displayName, 80, 'Student');
  }
  if (typeof patch.photoUrl === 'string' && patch.photoUrl.trim()) {
    sanitized.photoUrl = patch.photoUrl.trim().slice(0, 90000);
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
  conversationId?: string;
  messageId?: string;
  createdAtIso?: string;
}): Promise<{ conversation: ConanConversation; userMessage: ConanMessage }> {
  const conversationId = params.conversationId || makeSafeId('conv');
  const messageId = params.messageId || makeSafeId('msg');
  const nowIso = params.createdAtIso || new Date().toISOString();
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
  messageId?: string;
  createdAtIso?: string;
}): Promise<ConanMessage> {
  const messageId = params.messageId || makeSafeId('msg');
  const nowIso = params.createdAtIso || new Date().toISOString();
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

export async function replaceAssistantMessage(params: {
  uid: string;
  conversationId: string;
  previousMessageId: string;
  content: string;
  model: string;
  selectedClass: string;
  nextMessageCount: number;
  messageId?: string;
  createdAtIso?: string;
}): Promise<ConanMessage> {
  const messageId = params.messageId || makeSafeId('msg');
  const nowIso = params.createdAtIso || new Date().toISOString();
  const cleanContent = clampString(params.content, 25000, 'Response');
  const preview = clampString(cleanContent.replace(/\s+/g, ' '), 220, 'Study note');

  const message: ConanMessage = {
    id: messageId,
    conversationId: params.conversationId,
    userId: params.uid,
    role: 'assistant',
    content: cleanContent,
    model: clampString(params.model, 64),
    attachmentName: '',
    createdAtIso: nowIso,
  };

  const convRef = doc(db, CONVERSATIONS_COLLECTION, params.conversationId);
  const oldMsgRef = doc(
    db,
    CONVERSATIONS_COLLECTION,
    params.conversationId,
    'messages',
    params.previousMessageId,
  );
  const newMsgRef = doc(
    db,
    CONVERSATIONS_COLLECTION,
    params.conversationId,
    'messages',
    messageId,
  );

  try {
    const batch = writeBatch(db);
    batch.delete(oldMsgRef);
    batch.set(newMsgRef, {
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

export async function replaceMessagesFromEdit(params: {
  uid: string;
  conversationId: string;
  messageIdsToDelete: string[];
  editedText: string;
  model: string;
  selectedClass: string;
  nextMessageCount: number;
  messageId: string;
  createdAtIso: string;
}): Promise<ConanMessage> {
  const cleanContent = clampString(params.editedText, 25000, 'Question');
  const preview = clampString(cleanContent.replace(/\s+/g, ' '), 220, 'Question');

  const message: ConanMessage = {
    id: params.messageId,
    conversationId: params.conversationId,
    userId: params.uid,
    role: 'user',
    content: cleanContent,
    model: clampString(params.model, 64),
    attachmentName: '',
    createdAtIso: params.createdAtIso,
  };

  const convRef = doc(db, CONVERSATIONS_COLLECTION, params.conversationId);
  const newMsgRef = doc(
    db,
    CONVERSATIONS_COLLECTION,
    params.conversationId,
    'messages',
    params.messageId,
  );

  try {
    const batch = writeBatch(db);
    for (const oldId of params.messageIdsToDelete) {
      batch.delete(doc(db, CONVERSATIONS_COLLECTION, params.conversationId, 'messages', oldId));
    }
    batch.set(newMsgRef, {
      ...message,
      createdAt: serverTimestamp(),
    });
    batch.update(convRef, {
      lastMessagePreview: preview,
      messageCount: Math.min(Math.max(params.nextMessageCount, 1), 1000),
      selectedClass: clampString(params.selectedClass, 40, 'Class 10'),
      model: clampString(params.model, 64, 'gemini-4-hydrogen'),
      updatedAtIso: params.createdAtIso,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return message;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `${CONVERSATIONS_COLLECTION}/${params.conversationId}/messages/${params.messageId}`,
    );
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
    await deleteDoc(doc(db, BILLING_ACCOUNTS_COLLECTION, user.uid)).catch(() => undefined);
    await deleteDoc(doc(db, PROFILES_COLLECTION, user.uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, profilePath);
  }
  await deleteUser(user);
}

export async function ensureConanBillingAccount(uid: string): Promise<ConanBillingAccount> {
  const billingPath = `${BILLING_ACCOUNTS_COLLECTION}/${uid}`;
  const ref = doc(db, BILLING_ACCOUNTS_COLLECTION, uid);
  try {
    const snap = await getDoc(ref);
    const today = new Date().toISOString().slice(0, 10);
    if (snap.exists()) {
      const existingData = snap.data() as ConanBillingAccount;
      if (existingData.dailyResetDate !== today) {
        const nowIso = new Date().toISOString();
        await updateDoc(ref, {
          dailyTurnsUsed: 0,
          dailyResetDate: today,
          updatedAtIso: nowIso,
          updatedAt: serverTimestamp(),
        });
        return { ...existingData, dailyTurnsUsed: 0, dailyResetDate: today, updatedAtIso: nowIso };
      }
      return existingData;
    }

    const nowIso = new Date().toISOString();
    const initial: ConanBillingAccount = {
      uid,
      planId: 'free',
      status: 'active',
      trialUsed: false,
      trialConsentAccepted: false,
      entitlementToken: '',
      dailyTurnsUsed: 0,
      dailyResetDate: today,
      periodTurnsUsed: 0,
      updatedAtIso: nowIso,
    };

    await setDoc(ref, {
      ...initial,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return initial;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, billingPath);
  }
}

export function subscribeConanBillingAccount(
  uid: string,
  onData: (account: ConanBillingAccount | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const billingPath = `${BILLING_ACCOUNTS_COLLECTION}/${uid}`;
  const ref = doc(db, BILLING_ACCOUNTS_COLLECTION, uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as ConanBillingAccount);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, billingPath);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function updateConanBillingAccount(
  uid: string,
  patch: Partial<Omit<ConanBillingAccount, 'uid'>>,
): Promise<void> {
  const billingPath = `${BILLING_ACCOUNTS_COLLECTION}/${uid}`;
  const ref = doc(db, BILLING_ACCOUNTS_COLLECTION, uid);
  const nowIso = new Date().toISOString();
  const clean: Record<string, unknown> = {
    updatedAtIso: nowIso,
    updatedAt: serverTimestamp(),
  };

  if (patch.planId) clean.planId = patch.planId;
  if (patch.status) clean.status = patch.status;
  if (typeof patch.trialUsed === 'boolean') clean.trialUsed = patch.trialUsed;
  if (typeof patch.trialConsentAccepted === 'boolean') {
    clean.trialConsentAccepted = patch.trialConsentAccepted;
  }
  if (typeof patch.trialStartsAtIso === 'string') {
    clean.trialStartsAtIso = clampString(patch.trialStartsAtIso, 40);
  }
  if (typeof patch.trialExpiresAtIso === 'string') {
    clean.trialExpiresAtIso = clampString(patch.trialExpiresAtIso, 40);
  }
  if (typeof patch.planStartsAtIso === 'string') {
    clean.planStartsAtIso = clampString(patch.planStartsAtIso, 40);
  }
  if (typeof patch.planExpiresAtIso === 'string') {
    clean.planExpiresAtIso = clampString(patch.planExpiresAtIso, 40);
  }
  if (typeof patch.entitlementToken === 'string') {
    clean.entitlementToken = patch.entitlementToken.slice(0, 4096);
  }
  if (typeof patch.dailyTurnsUsed === 'number') {
    clean.dailyTurnsUsed = Math.max(0, Math.min(1000, Math.round(patch.dailyTurnsUsed)));
  }
  if (typeof patch.dailyResetDate === 'string') {
    clean.dailyResetDate = clampString(patch.dailyResetDate, 20);
  }
  if (typeof patch.periodTurnsUsed === 'number') {
    clean.periodTurnsUsed = Math.max(0, Math.min(100000, Math.round(patch.periodTurnsUsed)));
  }
  if (typeof patch.lastOrderId === 'string') {
    clean.lastOrderId = clampString(patch.lastOrderId, 128);
  }
  if (typeof patch.lastPaymentId === 'string') {
    clean.lastPaymentId = clampString(patch.lastPaymentId, 128);
  }

  try {
    await updateDoc(ref, clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, billingPath);
  }
}

export async function createUpiPaymentTransactionRecord(params: {
  uid: string;
  planId: 'plus_monthly' | 'plus_quarterly' | 'pro_yearly';
  amountInr: number;
  upiApp: 'google_pay_upi' | 'phonepe_upi';
  utrNumber: string;
  receiptNumber: string;
  upiVpaMasked?: string;
}): Promise<ConanPaymentTransaction> {
  const txId = makeSafeId('tx');
  const nowIso = new Date().toISOString();
  const tx: ConanPaymentTransaction = {
    id: txId,
    userId: params.uid,
    planId: params.planId,
    amountInr: Math.max(1, Math.min(50000, Math.round(params.amountInr))),
    currency: 'INR',
    gateway: params.upiApp,
    paymentMethod: params.upiApp,
    upiReferenceId: clampString(params.utrNumber, 128, 'utr'),
    receiptNumber: clampString(params.receiptNumber, 64, txId),
    ...(params.upiVpaMasked ? { upiVpaMasked: clampString(params.upiVpaMasked, 80) } : {}),
    status: 'pending_verification',
    createdAtIso: nowIso,
  };

  try {
    await setDoc(doc(db, PAYMENT_TRANSACTIONS_COLLECTION, txId), {
      ...tx,
      createdAt: serverTimestamp(),
    });
    return tx;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${PAYMENT_TRANSACTIONS_COLLECTION}/${txId}`);
  }
}

export async function updatePaymentTransactionRecord(
  txId: string,
  patch: Partial<{
    upiReferenceId: string;
    paymentMethod: string;
    receiptNumber: string;
    upiVpaMasked: string;
    status: 'pending_verification' | 'verified' | 'failed' | 'refunded';
  }>,
): Promise<void> {
  const txPath = `${PAYMENT_TRANSACTIONS_COLLECTION}/${txId}`;
  const clean: Record<string, unknown> = {};
  if (typeof patch.upiReferenceId === 'string') {
    clean.upiReferenceId = patch.upiReferenceId.slice(0, 128);
  }
  if (typeof patch.paymentMethod === 'string') {
    clean.paymentMethod = clampString(patch.paymentMethod, 40, 'google_pay_upi');
  }
  if (typeof patch.receiptNumber === 'string') {
    clean.receiptNumber = patch.receiptNumber.slice(0, 64);
  }
  if (typeof patch.upiVpaMasked === 'string') {
    clean.upiVpaMasked = patch.upiVpaMasked.slice(0, 80);
  }
  if (patch.status) clean.status = patch.status;

  try {
    await updateDoc(doc(db, PAYMENT_TRANSACTIONS_COLLECTION, txId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, txPath);
  }
}

export function subscribeUserTransactions(
  uid: string,
  onData: (items: ConanPaymentTransaction[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, PAYMENT_TRANSACTIONS_COLLECTION), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as ConanPaymentTransaction);
      list.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, PAYMENT_TRANSACTIONS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function recordAiUsageLog(params: {
  uid: string;
  requestId: string;
  modelUsed: string;
  taskCategory: string;
  complexity: 'low' | 'medium' | 'high';
  promptTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  thoughtsTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  estimatedCostInr: number;
  cacheHit: boolean;
  planId: string;
}): Promise<void> {
  const logId = makeSafeId('ulog');
  const nowIso = new Date().toISOString();
  const normalizedModel =
    params.modelUsed === 'gemini-3.1-flash-lite'
      ? 'gemini-3.1-flash-lite'
      : 'gemini-4-hydrogen';
  const validPlans = new Set<PlanTierId>([
    'free',
    'trial',
    'plus_monthly',
    'plus_quarterly',
    'pro_yearly',
  ]);
  const safePlanId: PlanTierId = validPlans.has(params.planId as PlanTierId)
    ? (params.planId as PlanTierId)
    : 'free';

  const entry: ConanAiUsageLog = {
    id: logId,
    userId: params.uid,
    requestId: clampString(params.requestId, 64, logId),
    modelUsed: normalizedModel,
    taskCategory: clampString(params.taskCategory, 48, 'GENERAL_CONVERSATION'),
    complexity: params.complexity,
    promptTokens: Math.max(0, Math.min(500000, Math.round(params.promptTokens))),
    cachedInputTokens: Math.max(0, Math.min(500000, Math.round(params.cachedInputTokens))),
    outputTokens: Math.max(0, Math.min(500000, Math.round(params.outputTokens))),
    thoughtsTokens: Math.max(0, Math.min(500000, Math.round(params.thoughtsTokens))),
    totalTokens: Math.max(0, Math.min(1000000, Math.round(params.totalTokens))),
    estimatedCostUsd: Math.max(0, Math.min(500, Number(params.estimatedCostUsd.toFixed(8)))),
    estimatedCostInr: Math.max(0, Math.min(50000, Number(params.estimatedCostInr.toFixed(6)))),
    cacheHit: Boolean(params.cacheHit),
    planId: safePlanId,
    createdAtIso: nowIso,
  };

  try {
    await setDoc(doc(db, AI_USAGE_LOGS_COLLECTION, logId), {
      ...entry,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${AI_USAGE_LOGS_COLLECTION}/${logId}`);
  }
}

export interface AdminFirestoreAnalytics {
  registeredUsers: number;
  activePaidSubscribers: number;
  activeTrialUsers: number;
  freeUsers: number;
  planBreakdown: Record<PlanTierId, number>;
  verifiedRevenueInr: number;
  successfulTxCount: number;
  failedTxCount: number;
  totalAiRequests: number;
  cacheHitCount: number;
  coreRequestsCount: number;
  swiftRequestsCount: number;
  totalTokens: number;
  totalAiCostUsd: number;
  totalAiCostInr: number;
  costPerActiveUserInr: number;
  recentTransactions: ConanPaymentTransaction[];
}

export async function fetchAdminFirestoreAnalytics(): Promise<AdminFirestoreAnalytics> {
  try {
    const [profilesSnap, billingSnap, txSnap, usageSnap] = await Promise.all([
      getDocs(collection(db, PROFILES_COLLECTION)),
      getDocs(collection(db, BILLING_ACCOUNTS_COLLECTION)),
      getDocs(collection(db, PAYMENT_TRANSACTIONS_COLLECTION)),
      getDocs(collection(db, AI_USAGE_LOGS_COLLECTION)),
    ]);

    const nowMs = Date.now();
    const planBreakdown: Record<PlanTierId, number> = {
      free: 0,
      trial: 0,
      daily_pass: 0,
      weekly_pass: 0,
      monthly_plus: 0,
      quarterly_pro: 0,
      annual_unlimited: 0,
      plus_monthly: 0,
      plus_quarterly: 0,
      pro_yearly: 0,
    };

    let activePaidSubscribers = 0;
    let activeTrialUsers = 0;
    let freeUsers = 0;

    for (const d of billingSnap.docs) {
      const b = d.data() as ConanBillingAccount;
      const expiryMs =
        b.planId === 'trial'
          ? Date.parse(b.trialExpiresAtIso || '')
          : Date.parse(b.planExpiresAtIso || '');
      const isExpired = Number.isFinite(expiryMs) && nowMs > expiryMs;

      if (b.status !== 'active' || isExpired || b.planId === 'free') {
        planBreakdown.free += 1;
        freeUsers += 1;
      } else if (b.planId === 'trial') {
        planBreakdown.trial += 1;
        activeTrialUsers += 1;
      } else {
        planBreakdown[b.planId] = (planBreakdown[b.planId] || 0) + 1;
        activePaidSubscribers += 1;
      }
    }

    const txs = txSnap.docs.map((d) => d.data() as ConanPaymentTransaction);
    txs.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

    let verifiedRevenueInr = 0;
    let successfulTxCount = 0;
    let failedTxCount = 0;
    for (const t of txs) {
      if (t.status === 'verified') {
        verifiedRevenueInr += t.amountInr || 0;
        successfulTxCount += 1;
      } else if (t.status === 'failed') {
        failedTxCount += 1;
      }
    }

    let cacheHitCount = 0;
    let coreRequestsCount = 0;
    let swiftRequestsCount = 0;
    let totalTokens = 0;
    let totalAiCostUsd = 0;
    let totalAiCostInr = 0;
    const activeUserIds = new Set<string>();

    for (const d of usageSnap.docs) {
      const u = d.data() as ConanAiUsageLog;
      activeUserIds.add(u.userId);
      if (u.cacheHit) cacheHitCount += 1;
      if (u.modelUsed === 'gemini-4-hydrogen') coreRequestsCount += 1;
      else swiftRequestsCount += 1;
      totalTokens += u.totalTokens || 0;
      totalAiCostUsd += u.estimatedCostUsd || 0;
      totalAiCostInr += u.estimatedCostInr || 0;
    }

    const activeDenominator = Math.max(1, activeUserIds.size || profilesSnap.size);

    return {
      registeredUsers: profilesSnap.size,
      activePaidSubscribers,
      activeTrialUsers,
      freeUsers: Math.max(freeUsers, profilesSnap.size - activePaidSubscribers - activeTrialUsers),
      planBreakdown,
      verifiedRevenueInr: Number(verifiedRevenueInr.toFixed(2)),
      successfulTxCount,
      failedTxCount,
      totalAiRequests: usageSnap.size,
      cacheHitCount,
      coreRequestsCount,
      swiftRequestsCount,
      totalTokens,
      totalAiCostUsd: Number(totalAiCostUsd.toFixed(6)),
      totalAiCostInr: Number(totalAiCostInr.toFixed(4)),
      costPerActiveUserInr: Number((totalAiCostInr / activeDenominator).toFixed(4)),
      recentTransactions: txs.slice(0, 20),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, BILLING_ACCOUNTS_COLLECTION);
  }
}
