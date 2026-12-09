import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebaseClient';
import type {
  ConanProfile,
  ConanStudentHubAccount,
  IstWeekInfo,
  SubscriptionBadgeTier,
} from '../types/conan';
import type {
  AiQuizGenerateInput,
  AiQuizGenerateResult,
  AiQuizQuotaInfo,
  NcertSyllabusByClass,
  QuizAchievementBadge,
  QuizAdminQuestion,
  QuizAttemptRecord,
  QuizClassLevel,
  QuizDefinition,
  QuizProgressRecord,
  QuizQuestionReview,
  QuizStatus,
  QuizSubmissionResult,
  StarLedgerEntry,
  StudentQuizDashboardStats,
  SubjectPerformanceMetric,
} from '../types/quiz';
import {
  buildWeeklyLeaderboardDocId,
  deriveStarBadgeTier,
  ensureStudentHubAccount,
  isLeaderboardClassLevel,
  resolveHigherBadgeTier,
} from './studentHubClient';

export const QUIZ_ADMIN_EMAIL = 'mallickhimanshusekhar1@gmail.com';

const COLLECTIONS = {
  quizzes: 'conan_quizzes',
  aiQuizzes: 'conan_ai_quizzes',
  progress: 'conan_quiz_progress',
  attempts: 'conan_quiz_attempts',
  ledger: 'conan_star_ledger',
  studentHub: 'conan_student_hub',
  weeklyLeaderboard: 'conan_weekly_leaderboard',
} as const;

export function isQuizAdminUser(user: User | null | undefined): boolean {
  if (!user || !user.email) return false;
  return user.email.trim().toLowerCase() === QUIZ_ADMIN_EMAIL && user.emailVerified === true;
}

export function buildProgressDocId(uid: string, quizId: string): string {
  return `${uid}__${quizId}`;
}

export function buildCompletionLedgerId(uid: string, quizId: string): string {
  return `${uid}__${quizId}__completion`;
}

export function buildPerfectLedgerId(uid: string, quizId: string): string {
  return `${uid}__${quizId}__perfect`;
}

async function quizApiFetch<T>(
  user: User | null,
  path: string,
  options: { method?: 'GET' | 'POST'; body?: Record<string, unknown> } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (user) {
    const idToken = await user.getIdToken();
    headers.Authorization = `Bearer ${idToken}`;
  }

  const response = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = (await response.json().catch(() => ({}))) as T & {
    ok?: boolean;
    error?: string;
  };
  if (!response.ok || data.ok === false) {
    throw new Error(data.error || `Quiz request failed (HTTP ${response.status}).`);
  }
  return data;
}

export async function fetchBuiltinQuizCatalog(
  user: User | null,
  includeKeys = false,
): Promise<QuizDefinition[]> {
  const qs = includeKeys ? '?includeKeys=1' : '';
  const data = await quizApiFetch<{ ok: true; quizzes: QuizDefinition[] }>(
    user,
    `/api/quizzes/catalog${qs}`,
  );
  return Array.isArray(data.quizzes) ? data.quizzes : [];
}

export async function loadFirestoreQuizzes(includeUnpublished = false): Promise<QuizDefinition[]> {
  try {
    const colRef = collection(db, COLLECTIONS.quizzes);
    const q = includeUnpublished
      ? query(colRef, limit(250))
      : query(colRef, where('status', '==', 'published'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const questions = Array.isArray(data.questions)
        ? (data.questions as QuizDefinition['questions'])
        : [];
      return {
        id: String(data.id || d.id),
        title: String(data.title || 'Untitled Quiz'),
        description: String(data.description || ''),
        classLevel: (data.classLevel as QuizClassLevel) || 'Class 10',
        subject: String(data.subject || 'Science'),
        chapter: String(data.chapter || 'General'),
        topic: String(data.topic || 'General'),
        difficulty: (data.difficulty as QuizDefinition['difficulty']) || 'Medium',
        category: (data.category as QuizDefinition['category']) || 'Chapter-wise Quiz',
        isFreeStarter: Boolean(data.isFreeStarter),
        starterOrder: typeof data.starterOrder === 'number' ? data.starterOrder : null,
        timeLimitSec: typeof data.timeLimitSec === 'number' ? data.timeLimitSec : null,
        maxAttempts: Math.max(1, Math.min(3, Number(data.maxAttempts) || 3)),
        starReward: 15,
        perfectBonusStars: 5,
        status: (data.status as QuizStatus) || 'published',
        source: 'firestore',
        questionCount: questions.length,
        questions,
        integrityHash: typeof data.integrityHash === 'string' ? data.integrityHash : '',
        createdByUid: typeof data.createdByUid === 'string' ? data.createdByUid : '',
        createdAtIso: typeof data.createdAtIso === 'string' ? data.createdAtIso : undefined,
        updatedAtIso: typeof data.updatedAtIso === 'string' ? data.updatedAtIso : undefined,
      };
    });
  } catch (err) {
    console.warn('[QUIZ] Firestore catalog read fallback:', err);
    return [];
  }
}

export async function fetchNcertSyllabusMap(): Promise<{
  syllabusTag: string;
  syllabusByClass: NcertSyllabusByClass;
}> {
  const data = await quizApiFetch<{
    ok: true;
    syllabusTag: string;
    syllabusByClass: NcertSyllabusByClass;
  }>(null, '/api/quizzes/syllabus');
  return {
    syllabusTag: data.syllabusTag || 'NCERT New Syllabus (2025–26 Rationalised)',
    syllabusByClass: data.syllabusByClass,
  };
}

export async function fetchAiQuizQuota(user: User): Promise<AiQuizQuotaInfo> {
  const data = await quizApiFetch<{ ok: true } & AiQuizQuotaInfo>(
    user,
    '/api/quizzes/ai/quota',
  );
  return {
    dailyLimit: data.dailyLimit,
    usedToday: data.usedToday,
    remainingDailyGenerations: data.remainingDailyGenerations,
  };
}

export async function loadStudentAiQuizzes(uid: string): Promise<QuizDefinition[]> {
  try {
    const colRef = collection(db, COLLECTIONS.aiQuizzes);
    const q = query(colRef, where('uid', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const questions = Array.isArray(data.questions)
        ? (data.questions as QuizDefinition['questions'])
        : [];
      return {
        id: String(data.id || d.id),
        uid: String(data.uid || uid),
        title: String(data.title || 'AI NCERT Quiz'),
        description: String(data.description || ''),
        classLevel: (data.classLevel as QuizClassLevel) || 'Class 10',
        subject: String(data.subject || 'Science'),
        chapter: String(data.chapter || 'NCERT Practice'),
        topic: String(data.topic || 'General'),
        difficulty: (data.difficulty as QuizDefinition['difficulty']) || 'Medium',
        category: (data.category as QuizDefinition['category']) || 'Chapter-wise Quiz',
        isFreeStarter: false,
        starterOrder: null,
        timeLimitSec: typeof data.timeLimitSec === 'number' ? data.timeLimitSec : null,
        maxAttempts: Math.max(1, Math.min(3, Number(data.maxAttempts) || 3)),
        starReward: 15,
        perfectBonusStars: 5,
        status: 'published',
        source: 'ai',
        syllabusTag:
          typeof data.syllabusTag === 'string'
            ? data.syllabusTag
            : 'NCERT New Syllabus (2025–26 Rationalised)',
        questionCount: questions.length,
        questions,
        integrityHash: typeof data.integrityHash === 'string' ? data.integrityHash : '',
        createdByUid: typeof data.createdByUid === 'string' ? data.createdByUid : uid,
        createdAtIso: typeof data.createdAtIso === 'string' ? data.createdAtIso : undefined,
        updatedAtIso: typeof data.updatedAtIso === 'string' ? data.updatedAtIso : undefined,
      };
    });
  } catch (err) {
    console.warn('[QUIZ] Student AI quizzes read fallback:', err);
    return [];
  }
}

export async function generateAndSaveStudentAiQuiz(
  user: User,
  input: AiQuizGenerateInput,
): Promise<AiQuizGenerateResult> {
  const res = await quizApiFetch<{ ok: true } & AiQuizGenerateResult>(
    user,
    '/api/quizzes/ai/generate',
    {
      method: 'POST',
      body: {
        ...input,
        mode: 'student',
      },
    },
  );

  const quiz = res.quiz;
  const docPayload = {
    id: quiz.id,
    uid: user.uid,
    title: quiz.title,
    description: quiz.description,
    classLevel: quiz.classLevel,
    subject: quiz.subject,
    chapter: quiz.chapter,
    topic: quiz.topic,
    difficulty: quiz.difficulty,
    category: quiz.category,
    isFreeStarter: false,
    starterOrder: null,
    timeLimitSec: quiz.timeLimitSec ?? null,
    maxAttempts: Math.max(1, Math.min(3, Number(quiz.maxAttempts) || 3)),
    starReward: 15,
    perfectBonusStars: 5,
    status: 'published' as const,
    source: 'ai' as const,
    syllabusTag: quiz.syllabusTag || 'NCERT New Syllabus (2025–26 Rationalised)',
    questionCount: quiz.questions.length,
    questions: quiz.questions,
    integrityHash: quiz.integrityHash || '',
    createdByUid: user.uid,
    createdAtIso: quiz.createdAtIso || new Date().toISOString(),
    updatedAtIso: quiz.updatedAtIso || new Date().toISOString(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, COLLECTIONS.aiQuizzes, quiz.id), docPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${COLLECTIONS.aiQuizzes}/${quiz.id}`);
    throw err;
  }

  return {
    quiz: {
      ...quiz,
      uid: user.uid,
      source: 'ai',
      isFreeStarter: false,
      starterOrder: null,
      status: 'published',
    },
    modelUsed: res.modelUsed,
    dailyLimit: res.dailyLimit,
    usedToday: res.usedToday,
    remainingDailyGenerations: res.remainingDailyGenerations,
  };
}

export async function generateAdminDraftQuizWithAi(
  user: User,
  input: AiQuizGenerateInput,
): Promise<AiQuizGenerateResult> {
  const res = await quizApiFetch<{ ok: true } & AiQuizGenerateResult>(
    user,
    '/api/quizzes/ai/generate',
    {
      method: 'POST',
      body: {
        ...input,
        mode: 'admin_draft',
      },
    },
  );
  return {
    quiz: res.quiz,
    modelUsed: res.modelUsed,
    dailyLimit: res.dailyLimit,
    usedToday: res.usedToday,
    remainingDailyGenerations: res.remainingDailyGenerations,
  };
}

export async function deleteStudentAiQuiz(quizId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, COLLECTIONS.aiQuizzes, quizId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${COLLECTIONS.aiQuizzes}/${quizId}`);
    throw err;
  }
}

/**
 * Loads and merges the verified built-in NCERT catalog with dynamic Admin-managed
 * Firestore quizzes AND the signed-in student's personalized AI NCERT quizzes.
 */
export async function loadMergedQuizCatalog(user: User): Promise<QuizDefinition[]> {
  const isAdmin = isQuizAdminUser(user);
  const [builtinQuizzes, firestoreQuizzes, studentAiQuizzes] = await Promise.all([
    fetchBuiltinQuizCatalog(user, isAdmin),
    loadFirestoreQuizzes(isAdmin),
    loadStudentAiQuizzes(user.uid),
  ]);

  const mergedMap = new Map<string, QuizDefinition>();
  for (const quiz of builtinQuizzes) {
    mergedMap.set(quiz.id, quiz);
  }
  for (const fsQuiz of firestoreQuizzes) {
    if (!isAdmin && fsQuiz.status !== 'published') {
      mergedMap.delete(fsQuiz.id);
      continue;
    }
    mergedMap.set(fsQuiz.id, fsQuiz);
  }
  for (const aiQuiz of studentAiQuizzes) {
    mergedMap.set(aiQuiz.id, aiQuiz);
  }

  return Array.from(mergedMap.values()).sort((a, b) => {
    if (a.classLevel !== b.classLevel) {
      return Number(a.classLevel.replace(/\D/g, '')) - Number(b.classLevel.replace(/\D/g, ''));
    }
    if (a.isFreeStarter !== b.isFreeStarter) return a.isFreeStarter ? -1 : 1;
    if (a.isFreeStarter && b.isFreeStarter) {
      return (a.starterOrder ?? 99) - (b.starterOrder ?? 99);
    }
    // Show student's newest AI-personalized quizzes near the top of the non-starter library
    if ((a.source === 'ai') !== (b.source === 'ai')) {
      return a.source === 'ai' ? -1 : 1;
    }
    if (a.source === 'ai' && b.source === 'ai') {
      return Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || '');
    }
    return a.title.localeCompare(b.title);
  });
}

export interface StudentQuizStateBundle {
  progressByQuizId: Record<string, QuizProgressRecord>;
  attempts: QuizAttemptRecord[];
  ledger: StarLedgerEntry[];
}

export async function loadStudentQuizState(uid: string): Promise<StudentQuizStateBundle> {
  const [progressSnap, attemptsSnap, ledgerSnap] = await Promise.all([
    getDocs(query(collection(db, COLLECTIONS.progress), where('uid', '==', uid), limit(200))),
    getDocs(query(collection(db, COLLECTIONS.attempts), where('uid', '==', uid), limit(150))),
    getDocs(query(collection(db, COLLECTIONS.ledger), where('uid', '==', uid), limit(200))),
  ]);

  const progressByQuizId: Record<string, QuizProgressRecord> = {};
  for (const d of progressSnap.docs) {
    const data = d.data() as Record<string, unknown>;
    const quizId = String(data.quizId || '');
    if (!quizId) continue;
    progressByQuizId[quizId] = {
      id: String(data.id || d.id),
      uid: String(data.uid || uid),
      quizId,
      quizTitle: String(data.quizTitle || 'Quiz'),
      classLevel: (data.classLevel as QuizClassLevel) || 'Class 10',
      subject: String(data.subject || 'General'),
      chapter: String(data.chapter || 'General'),
      category: (data.category as QuizProgressRecord['category']) || 'Chapter-wise Quiz',
      isFreeStarter: Boolean(data.isFreeStarter),
      attemptsUsed: Math.max(0, Math.min(3, Number(data.attemptsUsed) || 0)),
      maxAttempts: Math.max(1, Math.min(3, Number(data.maxAttempts) || 3)),
      bestScore: Math.max(0, Number(data.bestScore) || 0),
      latestScore: Math.max(0, Number(data.latestScore) || 0),
      totalQuestions: Math.max(1, Number(data.totalQuestions) || 5),
      bestAccuracy: Math.max(0, Math.min(100, Number(data.bestAccuracy) || 0)),
      completed: Boolean(data.completed),
      completionRewardClaimed: Boolean(data.completionRewardClaimed),
      perfectBonusClaimed: Boolean(data.perfectBonusClaimed),
      totalStarsEarnedOnQuiz: Math.max(0, Math.min(20, Number(data.totalStarsEarnedOnQuiz) || 0)),
      lastAttemptAtIso: String(data.lastAttemptAtIso || ''),
      updatedAtIso: String(data.updatedAtIso || ''),
    };
  }

  const attempts: QuizAttemptRecord[] = attemptsSnap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id || d.id),
        uid: String(data.uid || uid),
        quizId: String(data.quizId || ''),
        quizTitle: String(data.quizTitle || 'Quiz'),
        classLevel: (data.classLevel as QuizClassLevel) || 'Class 10',
        subject: String(data.subject || 'General'),
        chapter: String(data.chapter || 'General'),
        category: (data.category as QuizAttemptRecord['category']) || 'Chapter-wise Quiz',
        difficulty: (data.difficulty as QuizAttemptRecord['difficulty']) || 'Medium',
        isFreeStarter: Boolean(data.isFreeStarter),
        attemptNumber: Math.max(1, Math.min(3, Number(data.attemptNumber) || 1)),
        score: Math.max(0, Number(data.score) || 0),
        totalQuestions: Math.max(1, Number(data.totalQuestions) || 5),
        accuracyPercent: Math.max(0, Math.min(100, Number(data.accuracyPercent) || 0)),
        durationSec: Math.max(1, Number(data.durationSec) || 1),
        starsAwarded: Math.max(0, Math.min(20, Number(data.starsAwarded) || 0)),
        completionStarsAwarded: Number(data.completionStarsAwarded) === 15 ? 15 : 0,
        perfectBonusAwarded: Number(data.perfectBonusAwarded) === 5 ? 5 : 0,
        answers: Array.isArray(data.answers) ? data.answers.map((n) => Number(n) || 0) : [],
        rewardSignature: String(data.rewardSignature || ''),
        completedAtIso: String(data.completedAtIso || ''),
      };
    })
    .sort((a, b) => Date.parse(b.completedAtIso) - Date.parse(a.completedAtIso));

  const ledger: StarLedgerEntry[] = ledgerSnap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id || d.id),
        uid: String(data.uid || uid),
        quizId: String(data.quizId || ''),
        quizTitle: String(data.quizTitle || 'Quiz'),
        attemptId: String(data.attemptId || ''),
        classLevel: (data.classLevel as QuizClassLevel) || 'Class 10',
        subject: String(data.subject || 'General'),
        rewardType: (
          data.rewardType === 'quiz_perfect_bonus'
            ? 'quiz_perfect_bonus'
            : 'quiz_first_completion'
        ) as StarLedgerEntry['rewardType'],
        starsDelta: (Number(data.starsDelta) === 5 ? 5 : 15) as 5 | 15,
        rewardSignature: String(data.rewardSignature || ''),
        createdAtIso: String(data.createdAtIso || ''),
      };
    })
    .sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso));

  return { progressByQuizId, attempts, ledger };
}

interface BackendSubmitResponse {
  ok: true;
  attempt: QuizAttemptRecord;
  progress: QuizProgressRecord;
  reviews: QuizQuestionReview[];
  ledgerEntries: StarLedgerEntry[];
  completionStarsAwarded: number;
  perfectBonusAwarded: number;
  totalStarsAwarded: number;
  remainingAttempts: number;
  alreadyClaimedCompletion: boolean;
  alreadyClaimedPerfect: boolean;
  badge?: {
    tier: SubscriptionBadgeTier;
    label: string;
    source?: string;
    signature: string;
  };
}

/**
 * Submits quiz answers to the backend for authoritative grading & reward validation,
 * then executes a single atomic Firestore transaction to:
 * 1. Enforce max 3 attempts against live Firestore progress (prevents race conditions).
 * 2. Create deterministic star ledger entries (completion +15 once, perfect +5 once).
 * 3. Record immutable attempt history & update quiz progress.
 * 4. Credit `conan_student_hub` & `conan_weekly_leaderboard` atomically (including 500★ Gold / 1000★ Platinum upgrades).
 */
export async function submitQuizAttemptAtomic(params: {
  user: User;
  profile: ConanProfile;
  quiz: QuizDefinition;
  answers: number[];
  durationSec: number;
  existingProgress: QuizProgressRecord | null;
  studentHub: ConanStudentHubAccount | null;
  entitlementToken?: string;
  badgeTier: SubscriptionBadgeTier;
  badgeSignature: string;
  weekInfo: IstWeekInfo;
}): Promise<QuizSubmissionResult> {
  const {
    user,
    profile,
    quiz,
    answers,
    durationSec,
    existingProgress,
    entitlementToken = '',
    badgeTier,
    badgeSignature,
    weekInfo,
  } = params;

  // Ensure conan_student_hub/{uid} exists before the atomic transaction so brand-new
  // accounts never silently skip star crediting or leaderboard updates.
  const ensuredHub =
    params.studentHub ||
    (await ensureStudentHubAccount({
      uid: user.uid,
      initialPhotoUrl: profile.photoUrl || 'preset:nebula',
      initialBadgeTier: badgeTier,
      initialBadgeSignature: badgeSignature,
      initialWeekKey: weekInfo.weekKey,
    }));

  const submissionKey = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const serverRes = await quizApiFetch<BackendSubmitResponse>(user, '/api/quizzes/submit', {
    method: 'POST',
    body: {
      quizId: quiz.id,
      answers,
      durationSec,
      submissionKey,
      progressSnapshot: existingProgress,
      dynamicQuiz: quiz.source === 'firestore' || quiz.source === 'ai' ? quiz : null,
      displayName: profile.displayName,
      studentClassLevel: profile.selectedClass,
      entitlementToken,
      badgeSignature: ensuredHub.badgeSignature || badgeSignature || '',
      lifetimeStars: ensuredHub.lifetimeStars ?? 0,
      weeklyStars: ensuredHub.weeklyStars ?? 0,
      currentWeekKey: ensuredHub.currentWeekKey ?? weekInfo.weekKey,
    },
  });

  const progressDocId = buildProgressDocId(user.uid, quiz.id);
  const completionLedgerId = buildCompletionLedgerId(user.uid, quiz.id);
  const perfectLedgerId = buildPerfectLedgerId(user.uid, quiz.id);

  const progressRef = doc(db, COLLECTIONS.progress, progressDocId);
  const completionLedgerRef = doc(db, COLLECTIONS.ledger, completionLedgerId);
  const perfectLedgerRef = doc(db, COLLECTIONS.ledger, perfectLedgerId);
  const attemptRef = doc(db, COLLECTIONS.attempts, serverRes.attempt.id);
  const hubRef = doc(db, COLLECTIONS.studentHub, user.uid);

  const leaderboardClass = isLeaderboardClassLevel(profile.selectedClass)
    ? profile.selectedClass
    : null;
  const leaderboardDocId = leaderboardClass
    ? buildWeeklyLeaderboardDocId(weekInfo.weekKey, leaderboardClass, user.uid)
    : '';
  const leaderboardRef = leaderboardDocId
    ? doc(db, COLLECTIONS.weeklyLeaderboard, leaderboardDocId)
    : null;

  try {
    const txOutcome = await runTransaction(db, async (tx) => {
      const [
        liveProgressSnap,
        completionLedgerSnap,
        perfectLedgerSnap,
        hubSnap,
        leaderboardSnap,
      ] = await Promise.all([
        tx.get(progressRef),
        tx.get(completionLedgerRef),
        tx.get(perfectLedgerRef),
        tx.get(hubRef),
        leaderboardRef ? tx.get(leaderboardRef) : Promise.resolve(null),
      ]);

      const maxAttempts = Math.max(1, Math.min(3, quiz.maxAttempts || 3));
      const existingData = liveProgressSnap.exists()
        ? (liveProgressSnap.data() as Record<string, unknown>)
        : null;
      const liveAttemptsUsed = existingData ? Number(existingData.attemptsUsed) || 0 : 0;

      if (liveAttemptsUsed >= maxAttempts) {
        throw new Error(
          `Maximum attempts reached (${maxAttempts}/${maxAttempts}) for this quiz.`,
        );
      }

      const nextAttemptsUsed = liveAttemptsUsed + 1;
      const score = serverRes.attempt.score;
      const totalQuestions = serverRes.attempt.totalQuestions;
      const bestScore = Math.max(existingData ? Number(existingData.bestScore) || 0 : 0, score);
      const bestAccuracy = Math.round((bestScore / Math.max(1, totalQuestions)) * 100);

      // Atomic anti-duplication guard via deterministic ledger document existence
      const serverCompletionEntry = serverRes.ledgerEntries.find(
        (entry) => entry.rewardType === 'quiz_first_completion',
      );
      const serverPerfectEntry = serverRes.ledgerEntries.find(
        (entry) => entry.rewardType === 'quiz_perfect_bonus',
      );

      const grantCompletionStars =
        !completionLedgerSnap.exists() &&
        Boolean(serverCompletionEntry) &&
        !(existingData && Boolean(existingData.completionRewardClaimed));
      const grantPerfectBonus =
        !perfectLedgerSnap.exists() &&
        Boolean(serverPerfectEntry) &&
        score === totalQuestions &&
        !(existingData && Boolean(existingData.perfectBonusClaimed));

      const actualCompletionStars = grantCompletionStars ? 15 : 0;
      const actualPerfectStars = grantPerfectBonus ? 5 : 0;
      const actualTotalStars = actualCompletionStars + actualPerfectStars;

      const prevStarsOnQuiz = existingData
        ? Math.max(0, Number(existingData.totalStarsEarnedOnQuiz) || 0)
        : 0;
      const nextStarsOnQuiz = Math.min(20, prevStarsOnQuiz + actualTotalStars);
      const completedAtIso = serverRes.attempt.completedAtIso || new Date().toISOString();

      const finalProgress: QuizProgressRecord = {
        id: progressDocId,
        uid: user.uid,
        quizId: quiz.id,
        quizTitle: quiz.title.slice(0, 120),
        classLevel: quiz.classLevel,
        subject: quiz.subject.slice(0, 48),
        chapter: quiz.chapter.slice(0, 120),
        category: quiz.category,
        isFreeStarter: Boolean(quiz.isFreeStarter),
        attemptsUsed: nextAttemptsUsed,
        maxAttempts,
        bestScore,
        latestScore: score,
        totalQuestions,
        bestAccuracy,
        completed: true,
        completionRewardClaimed:
          Boolean(existingData?.completionRewardClaimed) ||
          completionLedgerSnap.exists() ||
          grantCompletionStars,
        perfectBonusClaimed:
          Boolean(existingData?.perfectBonusClaimed) ||
          perfectLedgerSnap.exists() ||
          grantPerfectBonus,
        totalStarsEarnedOnQuiz: nextStarsOnQuiz,
        lastAttemptAtIso: completedAtIso,
        updatedAtIso: completedAtIso,
      };

      if (!liveProgressSnap.exists()) {
        tx.set(progressRef, {
          ...finalProgress,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(progressRef, {
          quizTitle: finalProgress.quizTitle,
          attemptsUsed: finalProgress.attemptsUsed,
          bestScore: finalProgress.bestScore,
          latestScore: finalProgress.latestScore,
          bestAccuracy: finalProgress.bestAccuracy,
          completed: true,
          completionRewardClaimed: finalProgress.completionRewardClaimed,
          perfectBonusClaimed: finalProgress.perfectBonusClaimed,
          totalStarsEarnedOnQuiz: finalProgress.totalStarsEarnedOnQuiz,
          lastAttemptAtIso: finalProgress.lastAttemptAtIso,
          updatedAtIso: finalProgress.updatedAtIso,
          updatedAt: serverTimestamp(),
        });
      }

      const finalAttempt: QuizAttemptRecord = {
        ...serverRes.attempt,
        attemptNumber: nextAttemptsUsed,
        starsAwarded: actualTotalStars,
        completionStarsAwarded: actualCompletionStars,
        perfectBonusAwarded: actualPerfectStars,
      };

      tx.set(attemptRef, {
        ...finalAttempt,
        createdAt: serverTimestamp(),
      });

      const createdLedgerEntries: StarLedgerEntry[] = [];
      if (grantCompletionStars && serverCompletionEntry) {
        const entry: StarLedgerEntry = {
          ...serverCompletionEntry,
          id: completionLedgerId,
          starsDelta: 15,
        };
        tx.set(completionLedgerRef, {
          ...entry,
          createdAt: serverTimestamp(),
        });
        createdLedgerEntries.push(entry);
      }

      if (grantPerfectBonus && serverPerfectEntry) {
        const entry: StarLedgerEntry = {
          ...serverPerfectEntry,
          id: perfectLedgerId,
          starsDelta: 5,
        };
        tx.set(perfectLedgerRef, {
          ...entry,
          createdAt: serverTimestamp(),
        });
        createdLedgerEntries.push(entry);
      }

      // Atomically update conan_student_hub & conan_weekly_leaderboard (with server-signed 500★ Gold / 1000★ Platinum badge upgrade)
      const prevBadgeTier: SubscriptionBadgeTier = hubSnap.exists()
        ? ((hubSnap.data() as Record<string, unknown>).badgeTier as SubscriptionBadgeTier) || badgeTier
        : badgeTier;

      let effectiveBadgeTier: SubscriptionBadgeTier = serverRes.badge?.tier
        ? resolveHigherBadgeTier(serverRes.badge.tier, prevBadgeTier)
        : prevBadgeTier;
      let effectiveBadgeSignature = serverRes.badge?.signature || badgeSignature;
      const effectiveBadgeSource = serverRes.badge?.source || 'default';

      if (hubSnap.exists()) {
        const hubData = hubSnap.data() as Record<string, unknown>;
        const prevLifetime = Math.max(0, Number(hubData.lifetimeStars) || 0);
        const hubWeekKey = String(hubData.currentWeekKey || '');
        const prevWeekly =
          hubWeekKey === weekInfo.weekKey ? Math.max(0, Number(hubData.weeklyStars) || 0) : 0;
        const nextLifetime = prevLifetime + actualTotalStars;
        const nextWeekly = prevWeekly + actualTotalStars;
        const prevQuizCount = Math.max(0, Number(hubData.quizHistoryCount) || 0);
        const prevRecent = Array.isArray(hubData.recentQuizzes) ? hubData.recentQuizzes : [];

        const starDerivedTier = deriveStarBadgeTier(nextLifetime);
        effectiveBadgeTier = resolveHigherBadgeTier(effectiveBadgeTier, starDerivedTier);
        if (serverRes.badge?.tier === effectiveBadgeTier && serverRes.badge.signature) {
          effectiveBadgeSignature = serverRes.badge.signature;
        }

        const nextRecent = [
          {
            id: finalAttempt.id,
            subject: `${quiz.subject}: ${quiz.title}`.slice(0, 48),
            score,
            totalQuestions,
            starsEarned: actualTotalStars,
            completedAtIso,
          },
          ...prevRecent,
        ].slice(0, 20);

        tx.update(hubRef, {
          lifetimeStars: nextLifetime,
          weeklyStars: nextWeekly,
          currentWeekKey: weekInfo.weekKey,
          badgeTier: effectiveBadgeTier,
          badgeSignature: effectiveBadgeSignature,
          quizHistoryCount: prevQuizCount + 1,
          recentQuizzes: nextRecent,
          updatedAtIso: completedAtIso,
          updatedAt: serverTimestamp(),
        });

        if (leaderboardRef && leaderboardClass) {
          const lbPayload = {
            id: leaderboardDocId,
            uid: user.uid,
            weekKey: weekInfo.weekKey,
            classLevel: leaderboardClass,
            displayName: (profile.displayName || 'Student').slice(0, 60),
            photoUrl: String(hubData.photoUrl || profile.photoUrl || 'preset:nebula'),
            badgeTier: effectiveBadgeTier,
            badgeSignature: effectiveBadgeSignature,
            weeklyStars: nextWeekly,
            updatedAtIso: completedAtIso,
            updatedAt: serverTimestamp(),
          };
          if (leaderboardSnap && leaderboardSnap.exists()) {
            tx.update(leaderboardRef, {
              displayName: lbPayload.displayName,
              photoUrl: lbPayload.photoUrl,
              classLevel: lbPayload.classLevel,
              badgeTier: lbPayload.badgeTier,
              badgeSignature: lbPayload.badgeSignature,
              weeklyStars: lbPayload.weeklyStars,
              updatedAtIso: lbPayload.updatedAtIso,
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.set(leaderboardRef, lbPayload);
          }
        }
      }

      const tierRank = { silver: 0, gold: 1, platinum: 2 } as const;
      const unlockedNewTier = tierRank[effectiveBadgeTier] > tierRank[prevBadgeTier];
      const badgeLabel =
        effectiveBadgeTier === 'platinum'
          ? 'Platinum'
          : effectiveBadgeTier === 'gold'
            ? 'Gold'
            : 'Silver';

      return {
        attempt: finalAttempt,
        progress: finalProgress,
        ledgerEntriesCreated: createdLedgerEntries,
        completionStarsAwarded: actualCompletionStars,
        perfectBonusAwarded: actualPerfectStars,
        totalStarsAwarded: actualTotalStars,
        remainingAttempts: Math.max(0, maxAttempts - nextAttemptsUsed),
        alreadyClaimedCompletion: !grantCompletionStars,
        alreadyClaimedPerfect: score === totalQuestions && !grantPerfectBonus,
        upgradedBadge: {
          tier: effectiveBadgeTier,
          label: badgeLabel,
          source: effectiveBadgeSource,
          signature: effectiveBadgeSignature,
          unlockedNewTier,
          previousTier: prevBadgeTier,
        },
      };
    });

    return {
      ...txOutcome,
      reviews: serverRes.reviews,
    };
  } catch (err) {
    if (err instanceof Error && err.message.includes('Maximum attempts reached')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `${COLLECTIONS.progress}/${progressDocId}`);
    throw err;
  }
}

// ============================================================================
// ADMIN QUIZ CRUD (Verified Admin Only)
// ============================================================================

export interface AdminQuizFormInput {
  id?: string;
  title: string;
  description: string;
  classLevel: QuizClassLevel;
  subject: string;
  chapter: string;
  topic: string;
  difficulty: QuizDefinition['difficulty'];
  category: QuizDefinition['category'];
  isFreeStarter: boolean;
  starterOrder: number | null;
  timeLimitSec: number | null;
  maxAttempts: number;
  status: QuizStatus;
  questions: QuizAdminQuestion[];
  createdAtIso?: string;
}

export async function saveAdminQuiz(
  user: User,
  input: AdminQuizFormInput,
  _isEditingExisting: boolean,
): Promise<QuizDefinition> {
  const prepared = await quizApiFetch<{ ok: true; quiz: QuizDefinition }>(
    user,
    '/api/quizzes/admin/prepare',
    {
      method: 'POST',
      body: { quiz: input },
    },
  );

  const quiz = prepared.quiz;
  const quizRef = doc(db, COLLECTIONS.quizzes, quiz.id);
  try {
    const existingSnap = await getDoc(quizRef);
    if (existingSnap.exists()) {
      // Preserve immutable createdAt so firestore.rules allow update succeeds
      await updateDoc(quizRef, {
        ...quiz,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(quizRef, {
        ...quiz,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return quiz;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COLLECTIONS.quizzes}/${quiz.id}`);
    throw err;
  }
}

export async function toggleAdminQuizStatus(
  user: User,
  quiz: QuizDefinition,
  nextStatus: QuizStatus,
): Promise<QuizDefinition> {
  const questions = (quiz.questions || []).map((q, idx) => ({
    id: q.id || `q${idx + 1}`,
    prompt: q.prompt,
    options: q.options,
    correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
    explanation: q.explanation || 'Verified NCERT solution.',
  }));

  return saveAdminQuiz(
    user,
    {
      id: quiz.id,
      title: quiz.title,
      description: quiz.description,
      classLevel: quiz.classLevel,
      subject: quiz.subject,
      chapter: quiz.chapter,
      topic: quiz.topic,
      difficulty: quiz.difficulty,
      category: quiz.category,
      isFreeStarter: quiz.isFreeStarter,
      starterOrder: quiz.starterOrder,
      timeLimitSec: quiz.timeLimitSec,
      maxAttempts: quiz.maxAttempts,
      status: nextStatus,
      questions,
      createdAtIso: quiz.createdAtIso,
    },
    quiz.source === 'firestore',
  );
}

export async function deleteAdminQuiz(quizId: string): Promise<void> {
  const ref = doc(db, COLLECTIONS.quizzes, quizId);
  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${COLLECTIONS.quizzes}/${quizId}`);
  }
}

export async function seedVerifiedCatalogToFirestore(user: User): Promise<number> {
  const res = await quizApiFetch<{ ok: true; count: number; quizzes: QuizDefinition[] }>(
    user,
    '/api/quizzes/admin/seed-pack',
    { method: 'POST' },
  );

  let written = 0;
  for (const quiz of res.quizzes) {
    const ref = doc(db, COLLECTIONS.quizzes, quiz.id);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        ...quiz,
        createdByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...quiz,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    written += 1;
  }
  return written;
}

// ============================================================================
// STUDENT QUIZ DASHBOARD ANALYTICS (Streak, Subject Performance, Badges)
// ============================================================================

function toIstDateKey(isoString: string): string {
  const ms = Date.parse(isoString);
  if (!Number.isFinite(ms)) return '';
  const ist = new Date(ms + 5.5 * 60 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function computeDailyStreakDays(attempts: QuizAttemptRecord[]): number {
  if (attempts.length === 0) return 0;
  const uniqueDates = new Set<string>();
  for (const attempt of attempts) {
    const key = toIstDateKey(attempt.completedAtIso);
    if (key) uniqueDates.add(key);
  }
  if (uniqueDates.size === 0) return 0;

  const nowMs = Date.now();
  const todayKey = toIstDateKey(new Date(nowMs).toISOString());
  const yesterdayKey = toIstDateKey(new Date(nowMs - 86_400_000).toISOString());

  let cursorMs: number;
  if (uniqueDates.has(todayKey)) {
    cursorMs = nowMs;
  } else if (uniqueDates.has(yesterdayKey)) {
    cursorMs = nowMs - 86_400_000;
  } else {
    return 0;
  }

  let streak = 0;
  while (streak < 365) {
    const key = toIstDateKey(new Date(cursorMs).toISOString());
    if (!uniqueDates.has(key)) break;
    streak += 1;
    cursorMs -= 86_400_000;
  }
  return streak;
}

export function computeStudentQuizDashboard(params: {
  allQuizzes: QuizDefinition[];
  activeClassLevel: QuizClassLevel;
  progressByQuizId: Record<string, QuizProgressRecord>;
  attempts: QuizAttemptRecord[];
  ledger: StarLedgerEntry[];
  totalAccountStars: number;
}): StudentQuizDashboardStats {
  const {
    allQuizzes,
    activeClassLevel,
    progressByQuizId,
    attempts,
    ledger,
    totalAccountStars,
  } = params;

  const progressList = Object.values(progressByQuizId);
  const completedProgress = progressList.filter((p) => p.completed);
  const quizzesCompleted = completedProgress.length;

  const classStarterQuizzes = allQuizzes
    .filter((q) => q.classLevel === activeClassLevel && q.isFreeStarter && q.status === 'published')
    .slice(0, 5);

  const freeStarterTotal = classStarterQuizzes.length || 5;
  let freeStarterCompleted = 0;
  let remainingStarterAttempts = 0;
  let maxStarterAttemptsTotal = 0;

  for (const starter of classStarterQuizzes) {
    const maxAtt = starter.maxAttempts || 3;
    maxStarterAttemptsTotal += maxAtt;
    const prog = progressByQuizId[starter.id];
    const used = prog?.attemptsUsed ?? 0;
    remainingStarterAttempts += Math.max(0, maxAtt - used);
    if (prog?.completed) freeStarterCompleted += 1;
  }

  const quizStarsEarned = ledger.reduce((sum, entry) => sum + (Number(entry.starsDelta) || 0), 0);
  const averageBestAccuracy =
    completedProgress.length > 0
      ? Math.round(
          completedProgress.reduce((sum, p) => sum + p.bestAccuracy, 0) / completedProgress.length,
        )
      : 0;
  const perfectScoresCount = progressList.filter((p) => p.perfectBonusClaimed).length;
  const dailyStreakDays = computeDailyStreakDays(attempts);

  // Subject-wise performance aggregation
  const subjectMap = new Map<
    string,
    {
      attempts: number;
      accuracySum: number;
      bestAccuracy: number;
      completedQuizIds: Set<string>;
      starsEarned: number;
    }
  >();

  for (const attempt of attempts) {
    const key = attempt.subject || 'General';
    const current = subjectMap.get(key) || {
      attempts: 0,
      accuracySum: 0,
      bestAccuracy: 0,
      completedQuizIds: new Set<string>(),
      starsEarned: 0,
    };
    current.attempts += 1;
    current.accuracySum += attempt.accuracyPercent;
    current.bestAccuracy = Math.max(current.bestAccuracy, attempt.accuracyPercent);
    current.completedQuizIds.add(attempt.quizId);
    subjectMap.set(key, current);
  }

  for (const entry of ledger) {
    const key = entry.subject || 'General';
    const current = subjectMap.get(key);
    if (current) {
      current.starsEarned += entry.starsDelta;
    }
  }

  const subjectPerformance: SubjectPerformanceMetric[] = Array.from(subjectMap.entries())
    .map(([subject, stat]) => ({
      subject,
      attempts: stat.attempts,
      quizzesCompleted: stat.completedQuizIds.size,
      averageAccuracy: Math.round(stat.accuracySum / Math.max(1, stat.attempts)),
      bestAccuracy: stat.bestAccuracy,
      starsEarned: stat.starsEarned,
    }))
    .sort((a, b) => b.averageAccuracy - a.averageAccuracy);

  const badges: QuizAchievementBadge[] = [
    {
      id: 'first_spark',
      title: 'First Spark',
      description: 'Complete your first CONAN AI quiz and earn +15 stars.',
      unlocked: quizzesCompleted >= 1,
      accent: 'emerald',
      progressLabel: `${Math.min(1, quizzesCompleted)}/1`,
    },
    {
      id: 'starter_champion',
      title: 'Starter Champion',
      description: `Finish all ${freeStarterTotal} Free Starter quizzes for ${activeClassLevel}.`,
      unlocked: freeStarterCompleted >= freeStarterTotal && freeStarterTotal > 0,
      accent: 'gold',
      progressLabel: `${freeStarterCompleted}/${freeStarterTotal}`,
    },
    {
      id: 'perfectionist',
      title: 'Perfectionist',
      description: 'Score 100% on any quiz to unlock the +5 ★ Perfect Bonus.',
      unlocked: perfectScoresCount >= 1,
      accent: 'gold',
      progressLabel: `${perfectScoresCount} perfect`,
    },
    {
      id: 'streak_scholar',
      title: '3-Day Streak',
      description: 'Practice quizzes on 3 consecutive days.',
      unlocked: dailyStreakDays >= 3,
      accent: 'amber',
      progressLabel: `${dailyStreakDays}/3 days`,
    },
    {
      id: 'subject_ace',
      title: 'Subject Ace',
      description: 'Maintain 85%+ average best score across 3+ quizzes.',
      unlocked: quizzesCompleted >= 3 && averageBestAccuracy >= 85,
      accent: 'emerald',
      progressLabel: `${averageBestAccuracy}% avg`,
    },
    {
      id: 'star_collector',
      title: 'Star Collector',
      description: 'Earn 75 or more verified quiz stars in your star ledger.',
      unlocked: quizStarsEarned >= 75,
      accent: 'indigo',
      progressLabel: `${quizStarsEarned}/75 ★`,
    },
  ];

  return {
    totalStars: Math.max(totalAccountStars, quizStarsEarned),
    quizStarsEarned,
    quizzesCompleted,
    freeStarterCompleted,
    freeStarterTotal,
    remainingStarterAttempts,
    maxStarterAttemptsTotal: maxStarterAttemptsTotal || 15,
    averageBestAccuracy,
    perfectScoresCount,
    dailyStreakDays,
    subjectPerformance,
    badges,
  };
}
