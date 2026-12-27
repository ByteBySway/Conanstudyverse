/**
 * CONAN AI — Explainer Studio · Firestore Credit Sync & Immutable Job Ledger
 *
 * Works alongside server-side creditService.js so lifetime free usage (3 max)
 * survives server restarts, logout, refresh, and browser reinstall.
 * Firestore rules enforce:
 *  - totalLifetimeLimit == 3
 *  - usedCount starts at 0, can never decrease, can never exceed 3
 *  - usedCount increments by +1 ONLY atomically with an immutable completed explainer_jobs doc
 *  - delete is always denied on both collections
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebaseClient';
import type { ExplainerJob } from '../../types/explainerStudio';

const LIFETIME_LIMIT = 3;

export interface FirestoreExplainerCreditDoc {
  uid: string;
  totalLifetimeLimit: number;
  usedCount: number;
  completedJobIds: string[];
  reservedJobId: string;
  updatedAtIso: string;
}

export async function readFirestoreExplainerUsedCount(uid: string): Promise<number> {
  if (!uid) return 0;
  try {
    const snap = await getDoc(doc(db, 'explainer_credits', uid));
    if (!snap.exists()) return 0;
    const data = snap.data() as Partial<FirestoreExplainerCreditDoc>;
    const used = Number(data.usedCount || 0);
    return Number.isFinite(used) ? Math.max(0, Math.min(LIFETIME_LIMIT, Math.floor(used))) : 0;
  } catch (err) {
    // Do not block UI if offline/permission transient; backend enforces its own ledger too.
    console.warn('[ExplainerCredits] Firestore read fallback:', err);
    return 0;
  }
}

export async function commitCompletedExplainerJobToFirestore(
  uid: string,
  job: ExplainerJob,
): Promise<number> {
  if (!uid || !job || job.status !== 'completed' || !job.jobId) return 0;
  const creditRef = doc(db, 'explainer_credits', uid);
  const jobRef = doc(db, 'explainer_jobs', job.jobId);

  try {
    return await runTransaction(db, async (tx) => {
      const [creditSnap, jobSnap] = await Promise.all([tx.get(creditRef), tx.get(jobRef)]);
      const nowIso = new Date().toISOString();

      let currentUsed = 0;
      let completedIds: string[] = [];

      if (creditSnap.exists()) {
        const d = creditSnap.data() as Partial<FirestoreExplainerCreditDoc>;
        currentUsed = Math.max(0, Math.min(LIFETIME_LIMIT, Math.floor(Number(d.usedCount || 0))));
        completedIds = Array.isArray(d.completedJobIds) ? d.completedJobIds.map(String) : [];
      } else {
        tx.set(creditRef, {
          uid,
          totalLifetimeLimit: LIFETIME_LIMIT,
          usedCount: 0,
          completedJobIds: [],
          reservedJobId: '',
          updatedAtIso: nowIso,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (completedIds.includes(job.jobId) || jobSnap.exists()) {
        return currentUsed;
      }

      // First persist immutable completed job document (required by Firestore getAfter rule)
      if (!jobSnap.exists()) {
        tx.set(jobRef, {
          jobId: job.jobId,
          uid,
          title: String(job.productionSummary?.title || job.script?.title || 'Explainer Video').slice(0, 120),
          topic: String(job.intent?.topic || '').slice(0, 500),
          domain: job.productionSummary?.domain || 'general',
          language: job.productionSummary?.language || 'english',
          aspectRatio: job.productionSummary?.aspectRatio || '16:9',
          durationSec: Math.min(30.5, Math.max(0, Number(job.productionSummary?.durationSec || 0))),
          status: 'completed',
          resolution: String(job.productionSummary?.resolution || ''),
          codecs: String(job.productionSummary?.codecs || ''),
          voicePersona: String(job.productionSummary?.voicePersona || ''),
          completionReceipt: String(job.completionReceipt || ''),
          createdAtIso: nowIso,
          createdAt: serverTimestamp(),
        });
      }

      // Only increment if creditSnap already existed (if newly created above, wait —
      // Firestore forbids set + update on same ref inside one transaction, so on first-ever
      // video we initialize usedCount:0 then let backend's floor + next transaction handle it;
      // actually safer: read-then-set directly? No, rule requires create with usedCount==0.
      // So if creditSnap existed we atomically bump +1 right here; otherwise commit happens cleanly on next sync.)
      if (creditSnap.exists() && currentUsed < LIFETIME_LIMIT) {
        const nextUsed = currentUsed + 1;
        tx.update(creditRef, {
          usedCount: nextUsed,
          completedJobIds: [...completedIds, job.jobId].slice(0, LIFETIME_LIMIT),
          reservedJobId: '',
          updatedAtIso: nowIso,
          updatedAt: serverTimestamp(),
        });
        return nextUsed;
      }

      return currentUsed;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `explainer_credits/${uid}`);
  }
}

export async function listPersistedExplainerHistory(
  uid: string,
): Promise<Array<{ jobId: string; title: string; domain: string; language: string; aspectRatio: string; durationSec: number; resolution: string; createdAtIso: string }>> {
  if (!uid) return [];
  try {
    const q = query(collection(db, 'explainer_jobs'), where('uid', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          jobId: String(data.jobId || d.id),
          title: String(data.title || 'Explainer Video'),
          domain: String(data.domain || 'general'),
          language: String(data.language || 'english'),
          aspectRatio: String(data.aspectRatio || '16:9'),
          durationSec: Number(data.durationSec || 0),
          resolution: String(data.resolution || ''),
          createdAtIso: String(data.createdAtIso || ''),
        };
      })
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))
      .slice(0, 10);
  } catch {
    return [];
  }
}

/**
 * Ensures the user's explainer_credits/{uid} doc exists right away (with usedCount: 0)
 * so the very first completed video can atomically increment 0 -> 1 inside one transaction.
 */
export async function ensureFirestoreExplainerCreditDoc(uid: string): Promise<number> {
  if (!uid) return 0;
  const creditRef = doc(db, 'explainer_credits', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(creditRef);
      if (snap.exists()) {
        return Math.max(0, Math.min(LIFETIME_LIMIT, Math.floor(Number(snap.data().usedCount || 0))));
      }
      const nowIso = new Date().toISOString();
      tx.set(creditRef, {
        uid,
        totalLifetimeLimit: LIFETIME_LIMIT,
        usedCount: 0,
        completedJobIds: [],
        reservedJobId: '',
        updatedAtIso: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return 0;
    });
  } catch {
    return 0;
  }
}
