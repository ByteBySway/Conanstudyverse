import {
  Timestamp,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  AdminAuditLogRecord,
  AnyPaidPlanId,
  CanonicalSubscriptionState,
  PersistentPaymentSubmission,
  PersistentSubscriptionRecord,
  PersistentTrialRecord,
  PersistentUsageRecord,
  PlanTierId,
  UpiAppMethod,
} from '../types/conan';
import { OperationType, db, handleFirestoreError } from './firebaseClient';

const SUBSCRIPTIONS_COLLECTION = 'subscriptions';
const PAYMENT_SUBMISSIONS_COLLECTION = 'paymentSubmissions';
const UTR_LOCKS_COLLECTION = 'utr_locks';
const USAGE_COLLECTION = 'usage';
const TRIALS_COLLECTION = 'trials';
const ADMIN_AUDIT_LOGS_COLLECTION = 'admin_audit_logs';
const BILLING_ACCOUNTS_COLLECTION = 'conan_billing_accounts';
const PAYMENT_TRANSACTIONS_COLLECTION = 'conan_payment_transactions';

export function getUtcDateKey(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function computeDaysRemaining(expiresAtIso?: string, nowMs = Date.now()): number {
  if (!expiresAtIso) return 0;
  const ms = Date.parse(expiresAtIso);
  if (!Number.isFinite(ms) || ms <= nowMs) return 0;
  return Math.max(1, Math.ceil((ms - nowMs) / (24 * 60 * 60 * 1000)));
}

function makeAuditId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 120);
}

function toIsoFromMaybeTimestamp(val: unknown, fallbackIso?: string): string | undefined {
  if (typeof val === 'string' && val.trim()) return val;
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return fallbackIso;
}

export function deriveCanonicalSubscriptionState(params: {
  subscription: PersistentSubscriptionRecord | null;
  trial: PersistentTrialRecord | null;
  submissions: PersistentPaymentSubmission[];
  secretConfigError?: boolean;
  nowMs?: number;
}): {
  state: CanonicalSubscriptionState;
  planId: PlanTierId;
  expiresAtIso: string | null;
  daysRemaining: number;
  hasPendingPayment: boolean;
  latestPendingSubmission: PersistentPaymentSubmission | null;
  latestRejectedSubmission: PersistentPaymentSubmission | null;
} {
  const nowMs = params.nowMs ?? Date.now();
  const pending = params.submissions.find((s) => s.status === 'pending') || null;
  const rejected =
    params.submissions.find((s) => s.status === 'rejected') || null;
  const hasPendingPayment = Boolean(pending);

  if (params.secretConfigError && params.subscription && params.subscription.status === 'PRO_ACTIVE') {
    return {
      state: 'CONFIG_ERROR',
      planId: params.subscription.planId,
      expiresAtIso: params.subscription.expiresAtIso || null,
      daysRemaining: computeDaysRemaining(params.subscription.expiresAtIso, nowMs),
      hasPendingPayment,
      latestPendingSubmission: pending,
      latestRejectedSubmission: rejected,
    };
  }

  if (params.subscription && params.subscription.planId !== 'free' && params.subscription.planId !== 'trial') {
    const expiryMs = Date.parse(params.subscription.expiresAtIso || '');
    if (params.subscription.status === 'PRO_ACTIVE' && Number.isFinite(expiryMs) && expiryMs > nowMs) {
      return {
        state: 'PRO_ACTIVE',
        planId: params.subscription.planId,
        expiresAtIso: params.subscription.expiresAtIso || null,
        daysRemaining: computeDaysRemaining(params.subscription.expiresAtIso, nowMs),
        hasPendingPayment,
        latestPendingSubmission: pending,
        latestRejectedSubmission: rejected,
      };
    }
    return {
      state: hasPendingPayment ? 'PAYMENT_PENDING' : 'PRO_EXPIRED',
      planId: 'free',
      expiresAtIso: params.subscription.expiresAtIso || null,
      daysRemaining: 0,
      hasPendingPayment,
      latestPendingSubmission: pending,
      latestRejectedSubmission: rejected,
    };
  }

  if (params.trial && params.trial.status === 'active') {
    const trialExpiryMs = Date.parse(params.trial.expiresAtIso || '');
    if (Number.isFinite(trialExpiryMs) && trialExpiryMs > nowMs) {
      return {
        state: 'TRIAL',
        planId: 'trial',
        expiresAtIso: params.trial.expiresAtIso || null,
        daysRemaining: computeDaysRemaining(params.trial.expiresAtIso, nowMs),
        hasPendingPayment,
        latestPendingSubmission: pending,
        latestRejectedSubmission: rejected,
      };
    }
  }

  return {
    state: hasPendingPayment ? 'PAYMENT_PENDING' : 'FREE',
    planId: 'free',
    expiresAtIso: null,
    daysRemaining: 0,
    hasPendingPayment,
    latestPendingSubmission: pending,
    latestRejectedSubmission: rejected,
  };
}

/**
 * Atomic payment submission: locks the 12-digit UTR globally via `utr_locks/{utr}`
 * and writes `paymentSubmissions/{submissionId}` + mirrors into legacy `conan_payment_transactions`
 * in a single Firestore transaction so duplicate UTRs are rejected at the database level.
 */
export async function submitPaymentSubmissionAtomic(params: {
  submissionId: string;
  uid: string;
  email: string;
  displayName: string;
  planId: AnyPaidPlanId;
  planName: string;
  durationDays: number;
  amount: number;
  utr: string;
  paymentMethod: UpiAppMethod;
  receiptNumber: string;
  upiVpaMasked?: string;
  submittedAtIso?: string;
}): Promise<PersistentPaymentSubmission> {
  const cleanUtr = params.utr.replace(/\s+/g, '').trim();
  if (!/^\d{12}$/.test(cleanUtr)) {
    throw new Error('Please enter a valid 12-digit UPI UTR number.');
  }

  const nowIso = params.submittedAtIso || new Date().toISOString();
  const lockRef = doc(db, UTR_LOCKS_COLLECTION, cleanUtr);
  const subRef = doc(db, PAYMENT_SUBMISSIONS_COLLECTION, params.submissionId);
  const mirrorTxRef = doc(db, PAYMENT_TRANSACTIONS_COLLECTION, params.submissionId);

  const record: PersistentPaymentSubmission = {
    submissionId: params.submissionId,
    uid: params.uid,
    planId: params.planId,
    planName: params.planName.slice(0, 100),
    durationDays: Math.max(1, Math.min(1000, Math.round(params.durationDays))),
    amount: Math.max(4, Math.min(50000, Math.round(params.amount))),
    utr: cleanUtr,
    paymentMethod: params.paymentMethod,
    status: 'pending',
    submittedAtIso: nowIso,
    receiptNumber: params.receiptNumber.slice(0, 64),
    ...(params.email ? { email: params.email.trim().slice(0, 120) } : {}),
    ...(params.displayName ? { displayName: params.displayName.trim().slice(0, 80) } : {}),
    ...(params.upiVpaMasked ? { upiVpaMasked: params.upiVpaMasked.trim().slice(0, 80) } : {}),
  };

  try {
    await runTransaction(db, async (tx) => {
      const existingLock = await tx.get(lockRef);
      if (existingLock.exists()) {
        throw new Error('DUPLICATE_UTR');
      }

      tx.set(lockRef, {
        utr: cleanUtr,
        uid: params.uid,
        submissionId: params.submissionId,
        createdAt: serverTimestamp(),
      });

      tx.set(subRef, {
        ...record,
        submittedAt: serverTimestamp(),
      });

      // Keep legacy receipt history synced for backward compatibility
      tx.set(mirrorTxRef, {
        id: params.submissionId,
        userId: params.uid,
        planId: params.planId,
        amountInr: record.amount,
        currency: 'INR',
        gateway: params.paymentMethod,
        paymentMethod: params.paymentMethod,
        upiReferenceId: cleanUtr,
        receiptNumber: record.receiptNumber,
        ...(record.upiVpaMasked ? { upiVpaMasked: record.upiVpaMasked } : {}),
        status: 'pending_verification',
        createdAtIso: nowIso,
        createdAt: serverTimestamp(),
      });
    });
    return record;
  } catch (err) {
    if (err instanceof Error && err.message === 'DUPLICATE_UTR') {
      throw new Error('This 12-digit UTR number has already been submitted. Duplicate UTR blocked.');
    }
    handleFirestoreError(err, OperationType.WRITE, `${PAYMENT_SUBMISSIONS_COLLECTION}/${params.submissionId}`);
  }
}

/**
 * Permanent one-time trial creation using `trials/{uid}`.
 * Deleting `conan_billing_accounts/{uid}` cannot reset trial eligibility.
 */
export async function activateTrialRecordAtomic(params: {
  uid: string;
  startsAtIso: string;
  expiresAtIso: string;
  entitlementToken: string;
}): Promise<PersistentTrialRecord> {
  const trialRef = doc(db, TRIALS_COLLECTION, params.uid);
  const billingRef = doc(db, BILLING_ACCOUNTS_COLLECTION, params.uid);
  const startsMs = Date.parse(params.startsAtIso);
  const expiresMs = Date.parse(params.expiresAtIso);
  const activatedTs = Timestamp.fromMillis(Number.isFinite(startsMs) ? startsMs : Date.now());
  const expiresTs = Timestamp.fromMillis(
    Number.isFinite(expiresMs) ? expiresMs : Date.now() + 7 * 24 * 60 * 60 * 1000,
  );

  try {
    await runTransaction(db, async (tx) => {
      const existingTrial = await tx.get(trialRef);
      if (existingTrial.exists()) {
        throw new Error('TRIAL_ALREADY_USED');
      }

      const billingSnap = await tx.get(billingRef);
      tx.set(trialRef, {
        uid: params.uid,
        status: 'active',
        activatedAt: serverTimestamp(),
        expiresAt: expiresTs,
        activatedAtIso: params.startsAtIso,
        expiresAtIso: params.expiresAtIso,
      });

      if (billingSnap.exists()) {
        tx.update(billingRef, {
          planId: 'trial',
          status: 'active',
          trialUsed: true,
          trialConsentAccepted: true,
          trialStartsAtIso: params.startsAtIso,
          trialExpiresAtIso: params.expiresAtIso,
          entitlementToken: params.entitlementToken,
          periodTurnsUsed: 0,
          updatedAtIso: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(billingRef, {
          uid: params.uid,
          planId: 'trial',
          status: 'active',
          trialUsed: true,
          trialConsentAccepted: true,
          trialStartsAtIso: params.startsAtIso,
          trialExpiresAtIso: params.expiresAtIso,
          entitlementToken: params.entitlementToken,
          dailyTurnsUsed: 0,
          dailyResetDate: getUtcDateKey(),
          periodTurnsUsed: 0,
          updatedAtIso: new Date().toISOString(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      // keep unused variable warning suppressed safely
      void activatedTs;
    });

    return {
      uid: params.uid,
      status: 'active',
      activatedAtIso: params.startsAtIso,
      expiresAtIso: params.expiresAtIso,
    };
  } catch (err) {
    if (err instanceof Error && err.message === 'TRIAL_ALREADY_USED') {
      throw new Error('Your free 7-day trial has already been used on this account.');
    }
    handleFirestoreError(err, OperationType.WRITE, `${TRIALS_COLLECTION}/${params.uid}`);
  }
}

export async function getUserTrialRecord(uid: string): Promise<PersistentTrialRecord | null> {
  try {
    const snap = await getDoc(doc(db, TRIALS_COLLECTION, uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: data.uid,
      status: data.status,
      activatedAtIso: toIsoFromMaybeTimestamp(data.activatedAt, data.activatedAtIso),
      expiresAtIso: toIsoFromMaybeTimestamp(data.expiresAt, data.expiresAtIso),
    };
  } catch {
    return null;
  }
}

export async function getUserSubscriptionRecord(
  uid: string,
): Promise<PersistentSubscriptionRecord | null> {
  try {
    const snap = await getDoc(doc(db, SUBSCRIPTIONS_COLLECTION, uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: data.uid,
      planId: data.planId,
      status: data.status,
      startedAtIso: toIsoFromMaybeTimestamp(data.startedAt, data.startedAtIso),
      expiresAtIso: toIsoFromMaybeTimestamp(data.expiresAt, data.expiresAtIso),
      paymentSubmissionId: data.paymentSubmissionId || '',
      planName: data.planName,
      durationDays: data.durationDays,
      amountInr: data.amountInr,
      entitlementToken: data.entitlementToken,
      reviewedBy: data.reviewedBy,
      updatedAtIso: toIsoFromMaybeTimestamp(data.updatedAt, data.updatedAtIso),
    };
  } catch {
    return null;
  }
}

/**
 * Atomic increment-only daily UTC usage tracking in Firestore (`usage/{uid}_{YYYY-MM-DD}`).
 * Students cannot decrement or reset this counter due to Firestore Security Rules.
 */
export async function consumeDailyUsageAtomic(
  uid: string,
  planId: PlanTierId,
  nowMs = Date.now(),
): Promise<PersistentUsageRecord> {
  const dateKey = getUtcDateKey(nowMs);
  const usageId = `${uid}_${dateKey}`;
  const ref = doc(db, USAGE_COLLECTION, usageId);
  const nowIso = new Date(nowMs).toISOString();

  try {
    const nextTurns = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, {
          uid,
          date: dateKey,
          usedTurns: 1,
          planId,
          updatedAtIso: nowIso,
          updatedAt: serverTimestamp(),
        });
        return 1;
      }
      const current = Number(snap.data()?.usedTurns || 0);
      const updated = Math.min(1000, current + 1);
      tx.update(ref, {
        usedTurns: updated,
        planId,
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
      return updated;
    });

    return {
      uid,
      date: dateKey,
      usedTurns: nextTurns,
      planId,
      updatedAtIso: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${USAGE_COLLECTION}/${usageId}`);
  }
}

export async function readTodayUsageRecord(
  uid: string,
  nowMs = Date.now(),
): Promise<PersistentUsageRecord | null> {
  const dateKey = getUtcDateKey(nowMs);
  const usageId = `${uid}_${dateKey}`;
  try {
    const snap = await getDoc(doc(db, USAGE_COLLECTION, usageId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: data.uid,
      date: data.date,
      usedTurns: Number(data.usedTurns || 0),
      planId: data.planId,
      updatedAtIso: toIsoFromMaybeTimestamp(data.updatedAt, data.updatedAtIso),
    };
  } catch {
    return null;
  }
}

export function subscribeUserSubscription(
  uid: string,
  onData: (sub: PersistentSubscriptionRecord | null) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, SUBSCRIPTIONS_COLLECTION, uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        uid: data.uid,
        planId: data.planId,
        status: data.status,
        startedAtIso: toIsoFromMaybeTimestamp(data.startedAt, data.startedAtIso),
        expiresAtIso: toIsoFromMaybeTimestamp(data.expiresAt, data.expiresAtIso),
        paymentSubmissionId: data.paymentSubmissionId || '',
        planName: data.planName,
        durationDays: data.durationDays,
        amountInr: data.amountInr,
        entitlementToken: data.entitlementToken,
        reviewedBy: data.reviewedBy,
        updatedAtIso: toIsoFromMaybeTimestamp(data.updatedAt, data.updatedAtIso),
      });
    },
    () => onData(null),
  );
}

export function subscribeUserTrial(
  uid: string,
  onData: (trial: PersistentTrialRecord | null) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, TRIALS_COLLECTION, uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        uid: data.uid,
        status: data.status,
        activatedAtIso: toIsoFromMaybeTimestamp(data.activatedAt, data.activatedAtIso),
        expiresAtIso: toIsoFromMaybeTimestamp(data.expiresAt, data.expiresAtIso),
      });
    },
    () => onData(null),
  );
}

export function subscribeUserPaymentSubmissions(
  uid: string,
  onData: (items: PersistentPaymentSubmission[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, PAYMENT_SUBMISSIONS_COLLECTION),
    where('uid', '==', uid),
    orderBy('submittedAt', 'desc'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as PersistentPaymentSubmission);
      onData(items);
    },
    () => onData([]),
  );
}

export function subscribeUserTodayUsage(
  uid: string,
  onData: (usage: PersistentUsageRecord | null) => void,
): Unsubscribe {
  const dateKey = getUtcDateKey();
  return onSnapshot(
    doc(db, USAGE_COLLECTION, `${uid}_${dateKey}`),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        uid: data.uid,
        date: data.date,
        usedTurns: Number(data.usedTurns || 0),
        planId: data.planId,
        updatedAtIso: toIsoFromMaybeTimestamp(data.updatedAt, data.updatedAtIso),
      });
    },
    () => onData(null),
  );
}

export function subscribeAllPaymentSubmissionsAdmin(
  onData: (items: PersistentPaymentSubmission[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, PAYMENT_SUBMISSIONS_COLLECTION),
    orderBy('submittedAt', 'desc'),
    limit(200),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as PersistentPaymentSubmission));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, PAYMENT_SUBMISSIONS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeAdminAuditLogs(
  onData: (items: AdminAuditLogRecord[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, ADMIN_AUDIT_LOGS_COLLECTION),
    orderBy('createdAt', 'desc'),
    limit(150),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as AdminAuditLogRecord));
    },
    () => onData([]),
  );
}

/**
 * Admin-only atomic approval transaction:
 * 1. Confirms paymentSubmissions/{submissionId} is still `pending`.
 * 2. Marks submission `approved` with admin email + server timestamp.
 * 3. Creates/updates `subscriptions/{uid}` preserving any remaining validity period.
 * 4. Syncs `conan_billing_accounts/{uid}` with the server-signed entitlement token.
 * 5. Updates legacy `conan_payment_transactions/{submissionId}` if present.
 * 6. Appends an immutable `admin_audit_logs` record.
 */
export async function approvePaymentSubmissionAtomic(params: {
  submission: PersistentPaymentSubmission;
  adminUid: string;
  adminEmail: string;
  entitlementToken: string;
  planName: string;
  durationDays: number;
  amountInr: number;
  startsAtIso: string;
  expiresAtIso: string;
  reviewedAtIso: string;
  extendedFromExisting: boolean;
}): Promise<void> {
  const { submission } = params;
  const subRef = doc(db, PAYMENT_SUBMISSIONS_COLLECTION, submission.submissionId);
  const subscriptionRef = doc(db, SUBSCRIPTIONS_COLLECTION, submission.uid);
  const billingRef = doc(db, BILLING_ACCOUNTS_COLLECTION, submission.uid);
  const mirrorTxRef = doc(db, PAYMENT_TRANSACTIONS_COLLECTION, submission.submissionId);
  const auditId = makeAuditId('audit');
  const auditRef = doc(db, ADMIN_AUDIT_LOGS_COLLECTION, auditId);

  const startsTs = Timestamp.fromMillis(Date.parse(params.startsAtIso) || Date.now());
  const expiresTs = Timestamp.fromMillis(
    Date.parse(params.expiresAtIso) || Date.now() + params.durationDays * 24 * 60 * 60 * 1000,
  );

  try {
    await runTransaction(db, async (tx) => {
      const subSnap = await tx.get(subRef);
      if (!subSnap.exists()) {
        throw new Error('SUBMISSION_NOT_FOUND');
      }
      if (subSnap.data().status !== 'pending') {
        throw new Error('ALREADY_PROCESSED');
      }

      const [billingSnap, mirrorTxSnap] = await Promise.all([
        tx.get(billingRef),
        tx.get(mirrorTxRef),
      ]);

      tx.update(subRef, {
        status: 'approved',
        reviewedAt: serverTimestamp(),
        reviewedAtIso: params.reviewedAtIso,
        reviewedBy: params.adminEmail,
      });

      tx.set(subscriptionRef, {
        uid: submission.uid,
        planId: submission.planId,
        status: 'PRO_ACTIVE',
        startedAt: startsTs,
        expiresAt: expiresTs,
        startedAtIso: params.startsAtIso,
        expiresAtIso: params.expiresAtIso,
        paymentSubmissionId: submission.submissionId,
        planName: params.planName.slice(0, 100),
        durationDays: params.durationDays,
        amountInr: params.amountInr,
        entitlementToken: params.entitlementToken,
        reviewedBy: params.adminEmail,
        updatedAtIso: params.reviewedAtIso,
        updatedAt: serverTimestamp(),
      });

      if (billingSnap.exists()) {
        tx.update(billingRef, {
          planId: submission.planId,
          status: 'active',
          planStartsAtIso: params.startsAtIso,
          planExpiresAtIso: params.expiresAtIso,
          entitlementToken: params.entitlementToken,
          lastOrderId: submission.receiptNumber,
          lastPaymentId: submission.utr,
          updatedAtIso: params.reviewedAtIso,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(billingRef, {
          uid: submission.uid,
          planId: submission.planId,
          status: 'active',
          trialUsed: false,
          trialConsentAccepted: false,
          planStartsAtIso: params.startsAtIso,
          planExpiresAtIso: params.expiresAtIso,
          entitlementToken: params.entitlementToken,
          dailyTurnsUsed: 0,
          dailyResetDate: getUtcDateKey(),
          periodTurnsUsed: 0,
          lastOrderId: submission.receiptNumber,
          lastPaymentId: submission.utr,
          updatedAtIso: params.reviewedAtIso,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (mirrorTxSnap.exists()) {
        tx.update(mirrorTxRef, { status: 'verified' });
      }

      tx.set(auditRef, {
        id: auditId,
        adminUid: params.adminUid,
        adminEmail: params.adminEmail,
        action: 'approve_payment',
        submissionId: submission.submissionId,
        targetUid: submission.uid,
        planId: submission.planId,
        utr: submission.utr,
        reason: params.extendedFromExisting
          ? `Approved & extended existing pass by ${params.durationDays} days`
          : `Approved & activated ${params.durationDays}-day pass`,
        createdAtIso: params.reviewedAtIso,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_PROCESSED') {
      throw new Error('This payment submission has already been approved or rejected.');
    }
    if (err instanceof Error && err.message === 'SUBMISSION_NOT_FOUND') {
      throw new Error('Payment submission record not found.');
    }
    handleFirestoreError(err, OperationType.WRITE, `${PAYMENT_SUBMISSIONS_COLLECTION}/${submission.submissionId}`);
  }
}

export async function rejectPaymentSubmissionAtomic(params: {
  submission: PersistentPaymentSubmission;
  adminUid: string;
  adminEmail: string;
  rejectionReason: string;
  reviewedAtIso: string;
}): Promise<void> {
  const { submission } = params;
  const subRef = doc(db, PAYMENT_SUBMISSIONS_COLLECTION, submission.submissionId);
  const mirrorTxRef = doc(db, PAYMENT_TRANSACTIONS_COLLECTION, submission.submissionId);
  const auditId = makeAuditId('audit');
  const auditRef = doc(db, ADMIN_AUDIT_LOGS_COLLECTION, auditId);
  const cleanReason = params.rejectionReason.trim().slice(0, 300);

  try {
    await runTransaction(db, async (tx) => {
      const subSnap = await tx.get(subRef);
      if (!subSnap.exists()) {
        throw new Error('SUBMISSION_NOT_FOUND');
      }
      if (subSnap.data().status !== 'pending') {
        throw new Error('ALREADY_PROCESSED');
      }

      const mirrorTxSnap = await tx.get(mirrorTxRef);

      tx.update(subRef, {
        status: 'rejected',
        reviewedAt: serverTimestamp(),
        reviewedAtIso: params.reviewedAtIso,
        reviewedBy: params.adminEmail,
        rejectionReason: cleanReason,
      });

      if (mirrorTxSnap.exists()) {
        tx.update(mirrorTxRef, { status: 'failed' });
      }

      tx.set(auditRef, {
        id: auditId,
        adminUid: params.adminUid,
        adminEmail: params.adminEmail,
        action: 'reject_payment',
        submissionId: submission.submissionId,
        targetUid: submission.uid,
        planId: submission.planId,
        utr: submission.utr,
        reason: cleanReason,
        createdAtIso: params.reviewedAtIso,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_PROCESSED') {
      throw new Error('This payment submission has already been reviewed.');
    }
    if (err instanceof Error && err.message === 'SUBMISSION_NOT_FOUND') {
      throw new Error('Payment submission record not found.');
    }
    handleFirestoreError(err, OperationType.WRITE, `${PAYMENT_SUBMISSIONS_COLLECTION}/${submission.submissionId}`);
  }
}

const STAR_LEDGER_COLLECTION = 'conan_star_ledger';
const STUDENT_HUB_COLLECTION = 'conan_student_hub';

function computeCurrentIstWeekKey(nowMs = Date.now()): string {
  const ist = new Date(nowMs + (5 * 60 + 30) * 60 * 1000);
  const day = ist.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(ist.getTime() + diffToMonday * 24 * 60 * 60 * 1000);
  const y = monday.getUTCFullYear();
  const m = String(monday.getUTCMonth() + 1).padStart(2, '0');
  const d = String(monday.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Atomically records a server-signed +5 daily login star reward into the EXISTING
 * `conan_star_ledger` wallet (no duplicate star wallet) and increments `conan_student_hub`.
 * Duplicate claims for the same IST calendar day are blocked by Firestore document ID uniqueness.
 */
export async function persistDailyLoginStarsToFirestore(params: {
  uid: string;
  ledgerId: string;
  istDateKey: string;
  starsDelta: number;
  rewardSignature: string;
  claimedAtIso?: string;
}): Promise<{ alreadyClaimed: boolean; ledgerId: string; lifetimeStars?: number }> {
  const cleanLedgerId = params.ledgerId.replace(/[^a-zA-Z0-9_\-]/g, '');
  const ledgerRef = doc(db, STAR_LEDGER_COLLECTION, cleanLedgerId);
  const hubRef = doc(db, STUDENT_HUB_COLLECTION, params.uid);
  const createdAtIso = params.claimedAtIso || new Date().toISOString();
  const attemptId = `login_${params.istDateKey.replace(/-/g, '')}`;
  const starsDelta = 5;
  const weekKey = computeCurrentIstWeekKey();

  try {
    return await runTransaction(db, async (tx) => {
      const existingLedger = await tx.get(ledgerRef);
      if (existingLedger.exists()) {
        return { alreadyClaimed: true, ledgerId: cleanLedgerId };
      }

      const hubSnap = await tx.get(hubRef);

      tx.set(ledgerRef, {
        id: cleanLedgerId,
        uid: params.uid,
        quizId: params.istDateKey,
        quizTitle: 'Daily Login Reward',
        attemptId,
        classLevel: 'Class 10',
        subject: 'Reward',
        rewardType: 'daily_login_reward',
        starsDelta,
        rewardSignature: params.rewardSignature,
        createdAtIso,
        createdAt: serverTimestamp(),
      });

      let nextLifetime: number | undefined;
      if (hubSnap.exists()) {
        const hubData = hubSnap.data() as Record<string, unknown>;
        const prevLifetime = Math.max(0, Number(hubData.lifetimeStars) || 0);
        const hubWeekKey = String(hubData.currentWeekKey || '');
        const prevWeekly =
          hubWeekKey === weekKey ? Math.max(0, Number(hubData.weeklyStars) || 0) : 0;
        nextLifetime = prevLifetime + starsDelta;
        tx.update(hubRef, {
          lifetimeStars: nextLifetime,
          weeklyStars: prevWeekly + starsDelta,
          currentWeekKey: weekKey,
          updatedAtIso: createdAtIso,
          updatedAt: serverTimestamp(),
        });
      }

      return { alreadyClaimed: false, ledgerId: cleanLedgerId, lifetimeStars: nextLifetime };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${STAR_LEDGER_COLLECTION}/${cleanLedgerId}`);
  }
}

