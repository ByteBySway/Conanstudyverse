import {
  collection,
  deleteDoc,
  doc,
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
  ConanConversation,
  ConanMemoryCategory,
  ConanMemoryItem,
  ConanMemorySource,
} from '../types/conan';
import { createOptimisticId } from './conanFirestore';
import { OperationType, db, handleFirestoreError } from './firebaseClient';

const MEMORIES_COLLECTION = 'conan_memories';
const MAX_MEMORIES_PER_REQUEST = 15;
const MAX_PRIOR_SNIPPETS = 5;

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'your', 'about', 'what',
  'when', 'where', 'which', 'how', 'why', 'who', 'can', 'will', 'have', 'has',
  'had', 'not', 'but', 'are', 'was', 'were', 'been', 'being', 'into', 'than',
  'then', 'they', 'them', 'their', 'there', 'here', 'just', 'like', 'more',
  'some', 'such', 'only', 'also', 'very', 'explain', 'please', 'tell', 'give',
  'make', 'help', 'question', 'answer', 'bhai', 'yaar', 'hai', 'hain', 'kya',
  'kaise', 'karo', 'batao', 'samjhao', 'mein',
]);

function clampContent(raw: string): string {
  return String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 300);
}

function tokenize(text: string): Set<string> {
  const tokens = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097F\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(tokens);
}

function sortMemories(list: ConanMemoryItem[]): ConanMemoryItem[] {
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedAtIso.localeCompare(a.updatedAtIso);
  });
}

export function subscribeUserMemories(
  uid: string,
  onUpdate: (memories: ConanMemoryItem[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const path = MEMORIES_COLLECTION;
  const q = query(collection(db, path), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: ConanMemoryItem[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        items.push({
          id: String(d.id || docSnap.id),
          userId: String(d.userId || uid),
          category: (['preference', 'goal', 'project', 'fact', 'style'].includes(d.category)
            ? d.category
            : 'fact') as ConanMemoryCategory,
          content: String(d.content || ''),
          pinned: Boolean(d.pinned),
          enabled: d.enabled !== false,
          source: (d.source === 'profile' ? 'profile' : 'manual') as ConanMemorySource,
          createdAtIso: String(d.createdAtIso || new Date().toISOString()),
          updatedAtIso: String(d.updatedAtIso || new Date().toISOString()),
        });
      });
      onUpdate(sortMemories(items));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
      onError?.(err);
    },
  );
}

export async function createConanMemory(params: {
  uid: string;
  category: ConanMemoryCategory;
  content: string;
  pinned?: boolean;
  source?: ConanMemorySource;
}): Promise<ConanMemoryItem> {
  const cleanContent = clampContent(params.content);
  if (cleanContent.length < 3) {
    throw new Error('Memory note must be at least 3 characters.');
  }
  const id = createOptimisticId('mem');
  const nowIso = new Date().toISOString();
  const payload = {
    id,
    userId: params.uid,
    category: params.category,
    content: cleanContent,
    pinned: Boolean(params.pinned),
    enabled: true,
    source: params.source ?? 'manual',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, MEMORIES_COLLECTION, id), payload);
    return {
      id,
      userId: params.uid,
      category: params.category,
      content: cleanContent,
      pinned: Boolean(params.pinned),
      enabled: true,
      source: params.source ?? 'manual',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${MEMORIES_COLLECTION}/${id}`);
    throw err;
  }
}

export async function updateConanMemory(params: {
  uid: string;
  memoryId: string;
  category: ConanMemoryCategory;
  content: string;
  pinned: boolean;
  enabled: boolean;
}): Promise<void> {
  const cleanContent = clampContent(params.content);
  if (cleanContent.length < 3) {
    throw new Error('Memory note must be at least 3 characters.');
  }
  const ref = doc(db, MEMORIES_COLLECTION, params.memoryId);
  try {
    await updateDoc(ref, {
      category: params.category,
      content: cleanContent,
      pinned: Boolean(params.pinned),
      enabled: Boolean(params.enabled),
      updatedAtIso: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${MEMORIES_COLLECTION}/${params.memoryId}`);
    throw err;
  }
}

export async function deleteConanMemory(memoryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, MEMORIES_COLLECTION, memoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${MEMORIES_COLLECTION}/${memoryId}`);
    throw err;
  }
}

export async function clearAllConanMemories(memories: ConanMemoryItem[]): Promise<void> {
  if (memories.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const m of memories) {
      batch.delete(doc(db, MEMORIES_COLLECTION, m.id));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, MEMORIES_COLLECTION);
    throw err;
  }
}

/**
 * Selects the most relevant enabled user memories for the current turn.
 * Pinned items and preference/style rules always take priority, followed by
 * lexical overlap with the user's current prompt.
 */
export function selectRelevantMemories(
  memories: ConanMemoryItem[],
  prompt: string,
  memoryEnabled: boolean,
): Array<{ category: ConanMemoryCategory; content: string; pinned: boolean }> {
  if (!memoryEnabled || memories.length === 0) return [];
  const promptTokens = tokenize(prompt);

  const scored = memories
    .filter((m) => m.enabled && m.content.trim().length >= 3)
    .map((m) => {
      const memTokens = tokenize(m.content);
      let overlap = 0;
      for (const tok of memTokens) {
        if (promptTokens.has(tok)) overlap += 1;
      }
      let score = overlap * 3;
      if (m.pinned) score += 100;
      if (m.category === 'preference' || m.category === 'style') score += 4;
      if (m.category === 'goal' || m.category === 'project') score += 2;
      return { item: m, score };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.item.updatedAtIso.localeCompare(a.item.updatedAtIso);
    })
    .slice(0, MAX_MEMORIES_PER_REQUEST)
    .map(({ item }) => ({
      category: item.category,
      content: item.content,
      pinned: item.pinned,
    }));

  return scored;
}

/**
 * Retrieves lightweight relevant snippets from already-loaded previous conversations
 * (zero extra Firestore reads).
 */
export function retrievePriorConversationContext(params: {
  conversations: ConanConversation[];
  activeConversationId: string | null;
  prompt: string;
  memoryEnabled: boolean;
}): Array<{ title: string; snippet: string }> {
  if (!params.memoryEnabled || params.conversations.length === 0) return [];
  const promptTokens = tokenize(params.prompt);
  if (promptTokens.size === 0) return [];

  return params.conversations
    .filter((c) => c.id !== params.activeConversationId && c.lastMessagePreview.trim().length >= 10)
    .map((c) => {
      const hayTokens = tokenize(`${c.title} ${c.lastMessagePreview}`);
      let overlap = 0;
      for (const tok of hayTokens) {
        if (promptTokens.has(tok)) overlap += 1;
      }
      return { conv: c, overlap };
    })
    .filter((entry) => entry.overlap > 0)
    .sort((a, b) => {
      if (b.overlap !== a.overlap) return b.overlap - a.overlap;
      return b.conv.updatedAtIso.localeCompare(a.conv.updatedAtIso);
    })
    .slice(0, MAX_PRIOR_SNIPPETS)
    .map(({ conv }) => ({
      title: conv.title.slice(0, 90),
      snippet: conv.lastMessagePreview.slice(0, 320),
    }));
}
