import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CIRCLE_CLASS_WORLDS,
  DIRECT_UPI_MERCHANT,
  ECONOMY_PRICING,
  STARS_PACKS,
  buildDirectUpiDeepLink,
  formatStudyVerseId,
  type AdminAuditLogEntry,
  type AdminOverviewStats,
  type CircleBoard,
  type CircleClassLevel,
  type CircleResourceType,
  type CircleSubject,
  type CreatorDashboardStats,
  type CustomQuizCreateInput,
  type GuildAnalyticsReport,
  type GuildRecord,
  type NoteMarketplaceItem,
  type NoteModerationStatus,
  type PaymentOrderRecord,
  type PayoutRequestRecord,
  type PublicMiniUser,
  type PublicProfileSocialSummary,
  type QuizCatalogSummary,
  type QuizChallengerEntry,
  type QuizQuestionPublic,
  type QuizSessionPayload,
  type QuizSubmissionResult,
  type ReportCategory,
  type ReportOrAppealRecord,
  type SocialSafetyState,
  type StudentEconomyAccount,
  type UpiAppChoice,
  type WalletSummary,
  type WalletTransaction,
  type WeeklyCreatorEntry,
  type WeeklyRewardCycle,
} from '../src/types/studyCircle.ts';
import { moderateStudyCircleText } from '../src/lib/profanityModeration.ts';
import { AUTHORIZED_ADMIN_EMAIL, type AuthenticatedUser } from './firebaseAuthMiddleware.ts';
import {
  findServerQuizById,
  listPublicQuizzes,
  type ServerQuizDefinition,
  type ServerQuizQuestion,
} from './studyCircleQuizBank.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const DB_FILE_PATH = path.join(DATA_DIR, 'study-circle-db.json');
const PRIVATE_NOTES_DIR = path.resolve(__dirname, 'private_notes');

const YOUTUBE_PATTERN = /(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\//i;

interface ServerNoteRecord {
  id: string;
  authorUid: string;
  authorName: string;
  authorUsername: string;
  originalCreatorAttribution?: string;
  originSource?: 'student_upload' | 'legacy_migrated';
  migratedFromId?: string;
  isLegacyArchived?: boolean;
  legacyFileUrl?: string;
  title: string;
  description: string;
  previewText: string;
  resourceType: CircleResourceType;
  classLevel: CircleClassLevel;
  subject: CircleSubject;
  chapter: string;
  pricingType: 'free' | 'premium';
  priceStars: number;
  storedFileName: string;
  originalFileName: string;
  fileType: 'pdf' | 'image';
  fileSizeBytes: number;
  contentSha256: string;
  textSignature: string;
  likedByUids: string[];
  helpfulByUids: string[];
  unlockedByUids: string[];
  likeTimestampsMs: number[];
  viewsCount: number;
  downloadsCount: number;
  purchasesCount: number;
  reportsCount?: number;
  starsEarnedByCreator: number;
  promotedUntilIso: string | null;
  moderationStatus: NoteModerationStatus;
  moderationReason?: string;
  createdAtIso: string;
}

interface ServerQuizSession {
  sessionId: string;
  quizId: string;
  uid: string;
  guildId?: string;
  questionIds: string[];
  createdAtMs: number;
  expiresAtMs: number;
  completed: boolean;
}

interface ServerQuizSubmissionRecord {
  id: string;
  quizId: string;
  quizTitle: string;
  classLevel: CircleClassLevel;
  subject: CircleSubject;
  uid: string;
  guildId?: string;
  score: number;
  totalQuestions: number;
  percent: number;
  submittedAtIso: string;
}

interface ServerWalletState {
  uid: string;
  purchasedStars: number;
  earnedStars: number;
  rewardBalanceInr: number;
  pendingEarningsInr: number;
  totalWithdrawnInr: number;
}

interface ServerCustomQuizRecord extends ServerQuizDefinition {
  creatorUid: string;
  creatorName: string;
  creatorUsername: string;
  isHidden?: boolean;
  createdAtIso: string;
}

interface StoreDatabaseSchema {
  version: number;
  students: Record<string, StudentEconomyAccount>;
  wallets: Record<string, ServerWalletState>;
  transactions: WalletTransaction[];
  paymentOrders: Record<string, PaymentOrderRecord>;
  processedGatewayTxnIds: string[];
  guilds: Record<string, GuildRecord>;
  notes: Record<string, ServerNoteRecord>;
  customQuizzes: Record<string, ServerCustomQuizRecord>;
  blockedByUser: Record<string, string[]>;
  followEdges: Record<string, string[]>;
  quizSessions: Record<string, ServerQuizSession>;
  quizSubmissions: ServerQuizSubmissionRecord[];
  weeklyCycles: Record<string, WeeklyRewardCycle>;
  payoutRequests: Record<string, PayoutRequestRecord>;
  payoutDestinationsPrivate: Record<string, { rawDestination: string; method: 'upi' | 'bank_transfer' }>;
  reportsAndAppeals: Record<string, ReportOrAppealRecord>;
  adminAuditLogs: AdminAuditLogEntry[];
  archivedLegacyFirestoreIds: string[];
}

function createEmptyDb(): StoreDatabaseSchema {
  return {
    version: 1,
    students: {},
    wallets: {},
    transactions: [],
    paymentOrders: {},
    processedGatewayTxnIds: [],
    guilds: {},
    notes: {},
    customQuizzes: {},
    blockedByUser: {},
    followEdges: {},
    quizSessions: {},
    quizSubmissions: [],
    weeklyCycles: {},
    payoutRequests: {},
    payoutDestinationsPrivate: {},
    reportsAndAppeals: {},
    adminAuditLogs: [],
    archivedLegacyFirestoreIds: [],
  };
}

let dbCache: StoreDatabaseSchema | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function ensureStorageDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(PRIVATE_NOTES_DIR, { recursive: true });
}

function loadDbSync(): StoreDatabaseSchema {
  if (dbCache) return dbCache;
  ensureStorageDirectories();
  if (!fs.existsSync(DB_FILE_PATH)) {
    dbCache = createEmptyDb();
    persistDbSync(dbCache);
    return dbCache;
  }
  try {
    const raw = fs.readFileSync(DB_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreDatabaseSchema>;
    dbCache = {
      ...createEmptyDb(),
      ...parsed,
      students: parsed.students || {},
      wallets: parsed.wallets || {},
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      paymentOrders: parsed.paymentOrders || {},
      processedGatewayTxnIds: Array.isArray(parsed.processedGatewayTxnIds)
        ? parsed.processedGatewayTxnIds
        : [],
      guilds: parsed.guilds || {},
      notes: parsed.notes || {},
      customQuizzes: parsed.customQuizzes || {},
      blockedByUser: parsed.blockedByUser || {},
      followEdges: parsed.followEdges || {},
      quizSessions: parsed.quizSessions || {},
      quizSubmissions: Array.isArray(parsed.quizSubmissions) ? parsed.quizSubmissions : [],
      weeklyCycles: parsed.weeklyCycles || {},
      payoutRequests: parsed.payoutRequests || {},
      payoutDestinationsPrivate: parsed.payoutDestinationsPrivate || {},
      reportsAndAppeals: parsed.reportsAndAppeals || {},
      adminAuditLogs: Array.isArray(parsed.adminAuditLogs) ? parsed.adminAuditLogs : [],
      archivedLegacyFirestoreIds: Array.isArray(parsed.archivedLegacyFirestoreIds)
        ? parsed.archivedLegacyFirestoreIds
        : [],
    };
  } catch {
    dbCache = createEmptyDb();
  }
  return dbCache;
}

function persistDbSync(state: StoreDatabaseSchema): void {
  ensureStorageDirectories();
  const tmpPath = `${DB_FILE_PATH}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_FILE_PATH);
}

async function withDbMutation<T>(fn: (db: StoreDatabaseSchema) => T | Promise<T>): Promise<T> {
  let result!: T;
  let caughtError: unknown;

  const task = writeQueue.then(async () => {
    const db = loadDbSync();
    result = await fn(db);
    persistDbSync(db);
  });

  writeQueue = task.catch((err) => {
    caughtError = err;
  });

  await writeQueue;
  if (caughtError !== undefined) {
    throw caughtError;
  }
  return result;
}

function sanitizeId(raw: string, prefix = 'id'): string {
  const clean = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
  return clean || `${prefix}_${Date.now()}`;
}

function validateNoYoutube(text: string): void {
  if (YOUTUBE_PATTERN.test(text)) {
    throw new HttpError(400, 'YouTube links are not permitted anywhere inside Study Circle.');
  }
}

function normalizeClassLevel(input?: string): CircleClassLevel {
  if (input === 'Class 8' || input === 'Class 9' || input === 'Class 10' || input === 'Class 11') {
    return input;
  }
  return 'Class 10';
}

function normalizeBoard(input?: string): CircleBoard {
  if (input === 'CBSE' || input === 'ICSE' || input === 'State Board' || input === 'Other') {
    return input;
  }
  return 'CBSE';
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getStudentSessionState(uid: string) {
  const db = loadDbSync();
  const s = db.students[uid];
  if (!s) return null;
  return {
    sessionsValidAfterMs: s.sessionsValidAfterMs || 0,
    moderationStatus: s.moderationStatus || 'active',
    moderationReason: s.moderationReason,
  };
}

function getOrCreateWalletInternal(db: StoreDatabaseSchema, uid: string): ServerWalletState {
  if (!db.wallets[uid]) {
    db.wallets[uid] = {
      uid,
      purchasedStars: 0,
      earnedStars: 0,
      rewardBalanceInr: 0,
      pendingEarningsInr: 0,
      totalWithdrawnInr: 0,
    };
  }
  return db.wallets[uid];
}

function appendTransaction(
  db: StoreDatabaseSchema,
  tx: Omit<WalletTransaction, 'id' | 'createdAtIso'>,
): WalletTransaction {
  const entry: WalletTransaction = {
    ...tx,
    id: `tx_${crypto.randomBytes(6).toString('hex')}_${Date.now()}`,
    createdAtIso: new Date().toISOString(),
  };
  db.transactions.unshift(entry);
  if (db.transactions.length > 5000) {
    db.transactions.length = 5000;
  }
  return entry;
}

function deductStarsFromWallet(
  db: StoreDatabaseSchema,
  uid: string,
  amountStars: number,
  kind: WalletTransaction['kind'],
  description: string,
  referenceId?: string,
): void {
  const wallet = getOrCreateWalletInternal(db, uid);
  const available = wallet.purchasedStars + wallet.earnedStars;
  if (available < amountStars) {
    throw new HttpError(
      402,
      `Insufficient StudyVerse Stars balance. Need ${amountStars} Stars, you currently have ${available} Stars.`,
    );
  }
  let remaining = amountStars;
  const fromPurchased = Math.min(wallet.purchasedStars, remaining);
  wallet.purchasedStars -= fromPurchased;
  remaining -= fromPurchased;
  if (remaining > 0) {
    wallet.earnedStars -= remaining;
  }

  if (fromPurchased > 0) {
    appendTransaction(db, {
      uid,
      kind,
      currency: 'stars',
      balanceBucket: 'purchasedStars',
      delta: -fromPurchased,
      description,
      referenceId,
    });
  }
  if (amountStars - fromPurchased > 0) {
    appendTransaction(db, {
      uid,
      kind,
      currency: 'stars',
      balanceBucket: 'earnedStars',
      delta: -(amountStars - fromPurchased),
      description,
      referenceId,
    });
  }
}

export function getGatewayCapabilities() {
  const razorpayConfigured = Boolean(
    process.env.RAZORPAY_KEY_ID &&
      process.env.RAZORPAY_KEY_SECRET &&
      process.env.RAZORPAY_WEBHOOK_SECRET,
  );
  const phonepeConfigured = Boolean(process.env.PHONEPE_MERCHANT_ID && process.env.PHONEPE_SALT_KEY);
  return {
    directUpiQr: true,
    razorpay: razorpayConfigured,
    phonepe: phonepeConfigured,
    supportedUpiApps: ['direct_qr', 'gpay', 'phonepe', 'upi_intent'] as UpiAppChoice[],
  };
}

export function getIsoWeekInfo(date = new Date()): { weekId: string; weekLabel: string } {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const weekId = `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  return {
    weekId,
    weekLabel: `Week ${String(weekNo).padStart(2, '0')}, ${utc.getUTCFullYear()}`,
  };
}

// ============================================================================
// STUDENT ACCOUNT BOOTSTRAP, PROFILE CUSTOMISATION & SESSION REVOCATION
// ============================================================================

export async function bootstrapStudentAccount(
  authUser: AuthenticatedUser,
  body: {
    fullName?: string;
    username?: string;
    classLevel?: string;
    board?: string;
    ageCategory?: string;
    avatarUrl?: string;
  },
): Promise<{ student: StudentEconomyAccount; wallet: WalletSummary }> {
  return withDbMutation((db) => {
    const existing = db.students[authUser.uid];
    const nowIso = new Date().toISOString();
    if (existing) {
      existing.email = authUser.email || existing.email;
      existing.emailVerified = authUser.emailVerified;
      existing.isAdmin = authUser.isAdmin;
      existing.updatedAtIso = nowIso;
      if (body.classLevel && !existing.classLevel) {
        existing.classLevel = normalizeClassLevel(body.classLevel);
      }
      if (body.board && !existing.board) {
        existing.board = normalizeBoard(body.board);
      }
      const wallet = buildWalletSummary(db, authUser.uid);
      return { student: existing, wallet };
    }

    const baseName = (body.fullName || authUser.name || authUser.email.split('@')[0] || 'Scholar')
      .trim()
      .slice(0, 70);
    validateNoYoutube(baseName);
    const defaultUsername =
      sanitizeId(
        (body.username || baseName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'scholar').slice(0, 18),
        'scholar',
      ) + `_${authUser.uid.slice(-4).toLowerCase()}`;

    const student: StudentEconomyAccount = {
      uid: authUser.uid,
      email: authUser.email,
      emailVerified: authUser.emailVerified,
      fullName: baseName,
      displayName: baseName,
      username: defaultUsername.slice(0, 32),
      avatarUrl: (body.avatarUrl || '').trim().slice(0, 400),
      classLevel: normalizeClassLevel(body.classLevel),
      board: normalizeBoard(body.board),
      ageCategory: body.ageCategory === 'adult_18_plus' ? 'adult_18_plus' : 'under_18',
      moderationStatus: 'active',
      warningCount: 0,
      suspiciousFlagsCount: 0,
      nameChangeCount: 0,
      avatarChangeCount: 0,
      sessionsValidAfterMs: 0,
      creatorOfTheWeekCount: 0,
      isAdmin: authUser.isAdmin,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    db.students[authUser.uid] = student;
    getOrCreateWalletInternal(db, authUser.uid);
    return { student, wallet: buildWalletSummary(db, authUser.uid) };
  });
}

export async function customiseStudentProfile(
  authUser: AuthenticatedUser,
  payload: {
    displayName?: string;
    avatarUrl?: string;
    board?: string;
    classLevel?: string;
  },
): Promise<{ student: StudentEconomyAccount; wallet: WalletSummary; starsCharged: number }> {
  return withDbMutation((db) => {
    const student = db.students[authUser.uid];
    if (!student) {
      throw new HttpError(404, 'Student account not found.');
    }

    let starsCharged = 0;

    if (typeof payload.displayName === 'string') {
      const nextName = payload.displayName.trim().slice(0, 60);
      validateNoYoutube(nextName);
      if (nextName.length < 2) {
        throw new HttpError(400, 'Display name must be at least 2 characters.');
      }
      if (nextName !== student.displayName) {
        if (student.nameChangeCount >= 1) {
          starsCharged += ECONOMY_PRICING.profileNameChangeStars;
          deductStarsFromWallet(
            db,
            authUser.uid,
            ECONOMY_PRICING.profileNameChangeStars,
            'profile_name_spend',
            `Profile display name change to "${nextName}"`,
          );
        }
        student.displayName = nextName;
        student.nameChangeCount += 1;
      }
    }

    if (typeof payload.avatarUrl === 'string') {
      const nextAvatar = payload.avatarUrl.trim().slice(0, 500);
      validateNoYoutube(nextAvatar);
      if (nextAvatar && nextAvatar !== student.avatarUrl) {
        if (student.avatarChangeCount >= 1) {
          starsCharged += ECONOMY_PRICING.profileAvatarChangeStars;
          deductStarsFromWallet(
            db,
            authUser.uid,
            ECONOMY_PRICING.profileAvatarChangeStars,
            'profile_avatar_spend',
            'Custom profile picture update',
          );
        }
        student.avatarUrl = nextAvatar;
        student.avatarChangeCount += 1;
      }
    }

    // Security / essential board metadata stays FREE
    if (payload.board) {
      student.board = normalizeBoard(payload.board);
    }
    if (payload.classLevel && student.classLevel !== payload.classLevel) {
      student.classLevel = normalizeClassLevel(payload.classLevel);
    }

    student.updatedAtIso = new Date().toISOString();
    return { student, wallet: buildWalletSummary(db, authUser.uid), starsCharged };
  });
}

export async function revokeAllUserSessions(uid: string): Promise<{ revokedAtMs: number }> {
  return withDbMutation((db) => {
    const student = db.students[uid];
    const nowMs = Date.now();
    if (student) {
      student.sessionsValidAfterMs = nowMs;
      student.updatedAtIso = new Date(nowMs).toISOString();
    }
    return { revokedAtMs: nowMs };
  });
}

export async function exportAndEraseStudentEconomyData(uid: string) {
  return withDbMutation((db) => {
    const student = db.students[uid];
    const wallet = db.wallets[uid];
    const exportPayload = {
      exportedAtIso: new Date().toISOString(),
      student: student || null,
      wallet: wallet || null,
      transactions: db.transactions.filter((t) => t.uid === uid),
      payouts: Object.values(db.payoutRequests).filter((p) => p.uid === uid),
      notesUploaded: Object.values(db.notes).filter((n) => n.authorUid === uid),
    };

    if (student) {
      student.fullName = 'Deleted Student';
      student.displayName = 'Deleted Student';
      student.email = '';
      student.avatarUrl = '';
      student.sessionsValidAfterMs = Date.now();
      student.moderationStatus = 'banned';
      student.moderationReason = 'DPDP Account Erasure Completed';
    }
    delete db.blockedByUser[uid];
    delete db.followEdges[uid];
    Object.keys(db.followEdges).forEach((follower) => {
      db.followEdges[follower] = db.followEdges[follower].filter((u) => u !== uid);
    });
    Object.values(db.customQuizzes).forEach((q) => {
      if (q.creatorUid === uid) q.isHidden = true;
    });
    return exportPayload;
  });
}

// ============================================================================
// STARS WALLET & SERVER-VERIFIED UPI PAYMENTS (GOOGLE PAY / PHONEPE)
// ============================================================================

function buildWalletSummary(db: StoreDatabaseSchema, uid: string): WalletSummary {
  const w = getOrCreateWalletInternal(db, uid);
  return {
    uid,
    purchasedStars: w.purchasedStars,
    earnedStars: w.earnedStars,
    totalStars: w.purchasedStars + w.earnedStars,
    rewardBalanceInr: Number(w.rewardBalanceInr.toFixed(2)),
    pendingEarningsInr: Number(w.pendingEarningsInr.toFixed(2)),
    totalWithdrawnInr: Number(w.totalWithdrawnInr.toFixed(2)),
    transactions: db.transactions.filter((t) => t.uid === uid).slice(0, 60),
    orders: Object.values(db.paymentOrders)
      .filter((o) => o.uid === uid)
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))
      .slice(0, 30),
    gatewayConfigured: getGatewayCapabilities(),
  };
}

export function getWalletSummaryForUser(uid: string): WalletSummary {
  const db = loadDbSync();
  return buildWalletSummary(db, uid);
}

export async function createStarsPaymentOrder(
  authUser: AuthenticatedUser,
  params: { packId: string; preferredApp: UpiAppChoice },
): Promise<{
  order: PaymentOrderRecord;
  checkoutReady: boolean;
  gatewayPublicKeyId?: string;
  upiDeepLink?: string;
  qrImagePath?: string;
  merchantUpiId?: string;
  merchantName?: string;
  message: string;
}> {
  const pack = STARS_PACKS.find((p) => p.id === params.packId);
  if (!pack) {
    throw new HttpError(400, 'Invalid StudyVerse Stars pack selected.');
  }

  const caps = getGatewayCapabilities();
  const useDirectQr =
    params.preferredApp === 'direct_qr' || (!caps.razorpay && !caps.phonepe);
  const provider: PaymentOrderRecord['provider'] = useDirectQr
    ? 'direct_upi_qr'
    : params.preferredApp === 'phonepe' && caps.phonepe
      ? 'phonepe'
      : 'razorpay';
  const isProviderConfigured = useDirectQr
    ? true
    : provider === 'phonepe'
      ? caps.phonepe
      : caps.razorpay;

  const orderId = `sv_ord_${crypto.randomBytes(6).toString('hex')}`;
  let gatewayOrderId: string | undefined;

  if (provider === 'razorpay' && caps.razorpay) {
    const authHeader = Buffer.from(
      `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`,
    ).toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: pack.inrAmount * 100,
        currency: 'INR',
        receipt: orderId,
        notes: {
          studyverseOrderId: orderId,
          uid: authUser.uid,
          packId: pack.id,
          starsAmount: String(pack.starsAmount),
        },
      }),
    });
    if (!resp.ok) {
      throw new HttpError(502, 'Unable to reach Razorpay UPI order gateway right now.');
    }
    const rzpData = (await resp.json()) as { id?: string };
    gatewayOrderId = rzpData.id;
  }

  const upiDeepLink = useDirectQr ? buildDirectUpiDeepLink(pack.inrAmount, orderId) : undefined;

  return withDbMutation((db) => {
    const order: PaymentOrderRecord = {
      orderId,
      uid: authUser.uid,
      packId: pack.id,
      inrAmount: pack.inrAmount,
      starsAmount: pack.starsAmount,
      provider,
      preferredApp: params.preferredApp,
      status: isProviderConfigured ? 'created' : 'pending_gateway',
      gatewayOrderId,
      createdAtIso: new Date().toISOString(),
    };
    db.paymentOrders[orderId] = order;

    return {
      order,
      checkoutReady: isProviderConfigured,
      gatewayPublicKeyId: provider === 'razorpay' ? process.env.RAZORPAY_KEY_ID : undefined,
      upiDeepLink,
      qrImagePath: useDirectQr ? DIRECT_UPI_MERCHANT.qrImagePath : undefined,
      merchantUpiId: useDirectQr ? DIRECT_UPI_MERCHANT.upiId : undefined,
      merchantName: useDirectQr ? DIRECT_UPI_MERCHANT.payeeName : undefined,
      message: useDirectQr
        ? 'Zero-fee Direct Google Pay / UPI QR ready. Scan QR on laptop or tap Open in UPI App on phone, then enter your 12-digit UTR / UPI Reference ID below for verification.'
        : `Order ready for ${params.preferredApp.toUpperCase()} UPI checkout. Stars will be credited strictly after server webhook verification.`,
    };
  });
}

export async function submitDirectUpiUtr(
  authUser: AuthenticatedUser,
  orderId: string,
  rawUtr: string,
): Promise<PaymentOrderRecord> {
  const cleanUtr = String(rawUtr || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');

  if (!/^[A-Z0-9]{10,32}$/.test(cleanUtr)) {
    throw new HttpError(
      400,
      'Enter a valid 10 to 32 character UTR / UPI Reference ID (letters and numbers only).',
    );
  }

  return withDbMutation((db) => {
    const order = db.paymentOrders[orderId];
    if (!order) {
      throw new HttpError(404, 'Matching StudyVerse payment order not found.');
    }
    if (order.uid !== authUser.uid) {
      throw new HttpError(403, 'You are not authorised to submit a UTR for this order.');
    }
    if (order.status === 'paid_verified') {
      throw new HttpError(409, 'This order has already been verified and Stars credited.');
    }
    if (order.status === 'refunded') {
      throw new HttpError(409, 'This order has already been refunded.');
    }
    if (
      db.processedGatewayTxnIds.includes(cleanUtr) ||
      Object.values(db.paymentOrders).some(
        (other) =>
          other.orderId !== order.orderId &&
          other.status !== 'failed' &&
          other.submittedUtr === cleanUtr,
      )
    ) {
      throw new HttpError(
        409,
        'This UTR / UPI Reference ID has already been submitted for another order.',
      );
    }

    order.submittedUtr = cleanUtr;
    order.submittedAtIso = new Date().toISOString();
    order.status = 'pending_verification';
    order.rejectionReason = undefined;
    return order;
  });
}

function timingSafeHexMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function processVerifiedRazorpayWebhook(
  rawBody: Buffer,
  signatureHeader: string,
): Promise<{ credited: boolean; duplicate: boolean; orderId?: string }> {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  if (!secret) {
    throw new HttpError(503, 'Razorpay webhook secret is not configured.');
  }
  if (!signatureHeader) {
    throw new HttpError(400, 'Missing X-Razorpay-Signature header.');
  }
  const expectedSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  if (!timingSafeHexMatch(expectedSig, signatureHeader.trim())) {
    throw new HttpError(401, 'Invalid Razorpay webhook signature.');
  }

  const event = JSON.parse(rawBody.toString('utf8')) as {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          currency?: string;
          status?: string;
          notes?: { studyverseOrderId?: string };
        };
      };
    };
  };

  if (event.event !== 'payment.captured' && event.event !== 'order.paid') {
    return { credited: false, duplicate: false };
  }

  const payment = event.payload?.payment?.entity;
  const txnId = payment?.id || '';
  const rzpOrderId = payment?.order_id || '';
  const svOrderId = payment?.notes?.studyverseOrderId || '';
  const amountPaise = Number(payment?.amount || 0);
  const currency = (payment?.currency || '').toUpperCase();

  if (!txnId || currency !== 'INR') {
    throw new HttpError(400, 'Invalid payment entity payload.');
  }

  return withDbMutation((db) => {
    if (db.processedGatewayTxnIds.includes(txnId)) {
      return { credited: false, duplicate: true, orderId: svOrderId || undefined };
    }
    const order =
      (svOrderId ? db.paymentOrders[svOrderId] : undefined) ||
      Object.values(db.paymentOrders).find((o) => o.gatewayOrderId === rzpOrderId);
    if (!order) {
      throw new HttpError(404, 'Matching StudyVerse payment order not found.');
    }
    if (order.status === 'paid_verified') {
      return { credited: false, duplicate: true, orderId: order.orderId };
    }
    if (amountPaise !== order.inrAmount * 100) {
      order.status = 'failed';
      throw new HttpError(400, 'Captured amount does not match StudyVerse pack amount.');
    }

    db.processedGatewayTxnIds.push(txnId);
    order.status = 'paid_verified';
    order.gatewayTxnId = txnId;
    order.verifiedAtIso = new Date().toISOString();

    const wallet = getOrCreateWalletInternal(db, order.uid);
    wallet.purchasedStars += order.starsAmount;
    appendTransaction(db, {
      uid: order.uid,
      kind: 'stars_purchase',
      currency: 'stars',
      balanceBucket: 'purchasedStars',
      delta: order.starsAmount,
      description: `Verified UPI pack (${order.inrAmount} INR -> ${order.starsAmount} Stars)`,
      referenceId: txnId,
    });

    return { credited: true, duplicate: false, orderId: order.orderId };
  });
}

export async function processVerifiedPhonePeWebhook(
  rawBody: Buffer,
  xVerifyHeader: string,
): Promise<{ credited: boolean; duplicate: boolean; orderId?: string }> {
  const saltKey = process.env.PHONEPE_SALT_KEY || '';
  const saltIndex = process.env.PHONEPE_SALT_INDEX || '1';
  if (!saltKey) {
    throw new HttpError(503, 'PhonePe salt key is not configured.');
  }
  const bodyObj = JSON.parse(rawBody.toString('utf8')) as { response?: string };
  const base64Payload = bodyObj.response || '';
  if (!base64Payload || !xVerifyHeader) {
    throw new HttpError(400, 'Invalid PhonePe callback payload.');
  }
  const expectedChecksum = `${crypto
    .createHash('sha256')
    .update(`${base64Payload}${saltKey}`)
    .digest('hex')}###${saltIndex}`;
  if (!timingSafeHexMatch(expectedChecksum, xVerifyHeader.trim())) {
    throw new HttpError(401, 'Invalid PhonePe X-VERIFY signature.');
  }

  const decoded = JSON.parse(Buffer.from(base64Payload, 'base64').toString('utf8')) as {
    success?: boolean;
    code?: string;
    data?: {
      merchantTransactionId?: string;
      transactionId?: string;
      amount?: number;
      state?: string;
    };
  };

  if (!decoded.success || decoded.data?.state !== 'COMPLETED') {
    return { credited: false, duplicate: false };
  }

  const orderId = decoded.data.merchantTransactionId || '';
  const txnId = decoded.data.transactionId || orderId;
  const amountPaise = Number(decoded.data.amount || 0);

  return withDbMutation((db) => {
    if (db.processedGatewayTxnIds.includes(txnId)) {
      return { credited: false, duplicate: true, orderId };
    }
    const order = db.paymentOrders[orderId];
    if (!order) {
      throw new HttpError(404, 'Matching PhonePe order not found.');
    }
    if (order.status === 'paid_verified') {
      return { credited: false, duplicate: true, orderId };
    }
    if (amountPaise !== order.inrAmount * 100) {
      order.status = 'failed';
      throw new HttpError(400, 'PhonePe payment amount mismatch.');
    }

    db.processedGatewayTxnIds.push(txnId);
    order.status = 'paid_verified';
    order.gatewayTxnId = txnId;
    order.verifiedAtIso = new Date().toISOString();

    const wallet = getOrCreateWalletInternal(db, order.uid);
    wallet.purchasedStars += order.starsAmount;
    appendTransaction(db, {
      uid: order.uid,
      kind: 'stars_purchase',
      currency: 'stars',
      balanceBucket: 'purchasedStars',
      delta: order.starsAmount,
      description: `PhonePe UPI pack (${order.inrAmount} INR -> ${order.starsAmount} Stars)`,
      referenceId: txnId,
    });
    return { credited: true, duplicate: false, orderId };
  });
}

// ============================================================================
// GUILD SYSTEM, ANALYTICS (150 STARS) & QUIZ BATTLES
// ============================================================================

export function listGuilds(classLevel?: CircleClassLevel): GuildRecord[] {
  const db = loadDbSync();
  return Object.values(db.guilds)
    .filter((g) => !classLevel || g.classLevel === classLevel)
    .sort((a, b) => b.weeklyQuizPoints - a.weeklyQuizPoints || b.members.length - a.members.length);
}

export async function createGuild(
  authUser: AuthenticatedUser,
  body: {
    name: string;
    description: string;
    classLevel?: CircleClassLevel;
    subjectFocus?: string;
    bannerColor?: string;
    maxMembers?: number;
  },
): Promise<GuildRecord> {
  const name = (body.name || '').trim().slice(0, 60);
  const description = (body.description || '').trim().slice(0, 320);
  validateNoYoutube(name + ' ' + description);
  if (name.length < 3 || description.length < 8) {
    throw new HttpError(400, 'Guild name (min 3 chars) and description (min 8 chars) are required.');
  }

  return withDbMutation((db) => {
    const student = db.students[authUser.uid];
    if (!student) {
      throw new HttpError(404, 'Complete student registration before creating a guild.');
    }
    const targetClass = normalizeClassLevel(body.classLevel || student.classLevel);
    if (targetClass !== student.classLevel && !authUser.isAdmin) {
      throw new HttpError(
        403,
        `Students in ${student.classLevel} can only create guilds in their own ${student.classLevel} World.`,
      );
    }

    const maxMembers = Math.max(
      2,
      Math.min(ECONOMY_PRICING.defaultGuildMaxMembers, Math.round(body.maxMembers || 15)),
    );
    const id = sanitizeId(`guild_${name.toLowerCase().slice(0, 20)}_${Date.now().toString().slice(-5)}`, 'guild');
    const nowIso = new Date().toISOString();

    const guild: GuildRecord = {
      id,
      name,
      nameChangeCount: 1, // First guild name selection is FREE
      logoUrl: '',
      bannerColor: (body.bannerColor || 'violet').slice(0, 32),
      description,
      classLevel: targetClass,
      subjectFocus: (body.subjectFocus || 'All Subjects').trim().slice(0, 48),
      leaderUid: student.uid,
      coLeaderUids: [],
      maxMembers,
      members: [
        {
          uid: student.uid,
          displayName: student.displayName,
          username: student.username,
          classLevel: student.classLevel,
          role: 'leader',
          quizScoreTotal: 0,
          quizzesPlayed: 0,
          joinedAtIso: nowIso,
        },
      ],
      analyticsUnlocked: false,
      weeklyQuizPoints: 0,
      totalQuizPoints: 0,
      matchesWon: 0,
      feed: [],
      isFrozen: false,
      createdAtIso: nowIso,
    };

    db.guilds[id] = guild;
    return guild;
  });
}

export async function joinGuild(authUser: AuthenticatedUser, guildId: string): Promise<GuildRecord> {
  return withDbMutation((db) => {
    const guild = db.guilds[guildId];
    const student = db.students[authUser.uid];
    if (!guild || !student) throw new HttpError(404, 'Guild or student not found.');
    if (guild.isFrozen) throw new HttpError(403, 'This guild is currently frozen by moderation.');
    if (guild.classLevel !== student.classLevel && !authUser.isAdmin) {
      throw new HttpError(403, `Join guilds inside your assigned ${student.classLevel} World.`);
    }
    if (guild.members.some((m) => m.uid === student.uid)) {
      return guild;
    }
    if (guild.members.length >= guild.maxMembers) {
      throw new HttpError(409, `Guild is full (${guild.maxMembers}/${guild.maxMembers} members).`);
    }
    guild.members.push({
      uid: student.uid,
      displayName: student.displayName,
      username: student.username,
      classLevel: student.classLevel,
      role: 'member',
      quizScoreTotal: 0,
      quizzesPlayed: 0,
      joinedAtIso: new Date().toISOString(),
    });
    return guild;
  });
}

export async function updateGuildSettingsWithStars(
  authUser: AuthenticatedUser,
  guildId: string,
  payload: {
    name?: string;
    logoUrl?: string;
    description?: string;
    bannerColor?: string;
    promoteCoLeaderUid?: string;
    demoteCoLeaderUid?: string;
    unlockAnalytics?: boolean;
  },
): Promise<{ guild: GuildRecord; wallet: WalletSummary; starsCharged: number }> {
  return withDbMutation((db) => {
    const guild = db.guilds[guildId];
    if (!guild) throw new HttpError(404, 'Guild not found.');
    const isLeader = guild.leaderUid === authUser.uid;
    const isCoLeader = guild.coLeaderUids.includes(authUser.uid);
    if (!isLeader && !isCoLeader && !authUser.isAdmin) {
      throw new HttpError(403, 'Only Guild Leaders and Co-Leaders can manage guild settings.');
    }

    let starsCharged = 0;

    if (typeof payload.name === 'string') {
      const nextName = payload.name.trim().slice(0, 60);
      validateNoYoutube(nextName);
      if (nextName.length < 3) throw new HttpError(400, 'Guild name must be at least 3 characters.');
      if (nextName !== guild.name) {
        if (guild.nameChangeCount >= 1) {
          starsCharged += ECONOMY_PRICING.guildNameChangeStars;
          deductStarsFromWallet(
            db,
            authUser.uid,
            ECONOMY_PRICING.guildNameChangeStars,
            'guild_rename_spend',
            `Guild rename to "${nextName}"`,
            guild.id,
          );
        }
        guild.name = nextName;
        guild.nameChangeCount += 1;
      }
    }

    if (typeof payload.logoUrl === 'string') {
      const nextLogo = payload.logoUrl.trim().slice(0, 500);
      validateNoYoutube(nextLogo);
      if (nextLogo && nextLogo !== guild.logoUrl) {
        starsCharged += ECONOMY_PRICING.guildLogoChangeStars;
        deductStarsFromWallet(
          db,
          authUser.uid,
          ECONOMY_PRICING.guildLogoChangeStars,
          'guild_logo_spend',
          `Guild logo update for "${guild.name}"`,
          guild.id,
        );
        guild.logoUrl = nextLogo;
      }
    }

    if (payload.unlockAnalytics && !guild.analyticsUnlocked) {
      starsCharged += ECONOMY_PRICING.guildAnalyticsUnlockStars;
      deductStarsFromWallet(
        db,
        authUser.uid,
        ECONOMY_PRICING.guildAnalyticsUnlockStars,
        'guild_analytics_unlock_spend',
        `Unlocked Guild Performance Analytics for "${guild.name}"`,
        guild.id,
      );
      guild.analyticsUnlocked = true;
      guild.analyticsUnlockedAtIso = new Date().toISOString();
    }

    if (typeof payload.description === 'string') {
      const cleanDesc = payload.description.trim().slice(0, 320);
      validateNoYoutube(cleanDesc);
      if (cleanDesc.length >= 8) guild.description = cleanDesc;
    }

    if (typeof payload.bannerColor === 'string') {
      guild.bannerColor = payload.bannerColor.trim().slice(0, 32) || guild.bannerColor;
    }

    if (isLeader && payload.promoteCoLeaderUid) {
      const target = guild.members.find((m) => m.uid === payload.promoteCoLeaderUid);
      if (target && target.uid !== guild.leaderUid) {
        if (!guild.coLeaderUids.includes(target.uid)) {
          guild.coLeaderUids.push(target.uid);
        }
        target.role = 'co_leader';
      }
    }

    if (isLeader && payload.demoteCoLeaderUid) {
      guild.coLeaderUids = guild.coLeaderUids.filter((id) => id !== payload.demoteCoLeaderUid);
      const target = guild.members.find((m) => m.uid === payload.demoteCoLeaderUid);
      if (target && target.uid !== guild.leaderUid) {
        target.role = 'member';
      }
    }

    return { guild, wallet: buildWalletSummary(db, authUser.uid), starsCharged };
  });
}

export async function postGuildFeedMessage(
  authUser: AuthenticatedUser,
  guildId: string,
  body: string,
): Promise<GuildRecord> {
  const cleanBody = (body || '').trim().slice(0, 1000);
  validateNoYoutube(cleanBody);
  if (cleanBody.length < 2) {
    throw new HttpError(400, 'Guild post cannot be empty.');
  }
  return withDbMutation((db) => {
    const guild = db.guilds[guildId];
    const student = db.students[authUser.uid];
    if (!guild || !student) throw new HttpError(404, 'Guild or student not found.');
    const member = guild.members.find((m) => m.uid === authUser.uid);
    if (!member) throw new HttpError(403, 'Join this guild before posting to the Guild Feed.');

    guild.feed.unshift({
      id: `gf_${crypto.randomBytes(5).toString('hex')}`,
      guildId,
      authorUid: student.uid,
      authorName: student.displayName,
      authorUsername: student.username,
      role: member.role,
      body: cleanBody,
      createdAtIso: new Date().toISOString(),
    });
    if (guild.feed.length > 80) guild.feed.length = 80;
    return guild;
  });
}

export function getGuildAnalyticsReport(
  authUser: AuthenticatedUser,
  guildId: string,
): GuildAnalyticsReport {
  const db = loadDbSync();
  const guild = db.guilds[guildId];
  if (!guild) throw new HttpError(404, 'Guild not found.');

  const isAuthorisedLeader =
    guild.leaderUid === authUser.uid || guild.coLeaderUids.includes(authUser.uid) || authUser.isAdmin;
  if (!isAuthorisedLeader) {
    throw new HttpError(
      403,
      'Access denied. Only authorised Guild Leaders and Co-Leaders can view Guild Performance Analytics.',
    );
  }
  if (!guild.analyticsUnlocked && !authUser.isAdmin) {
    throw new HttpError(
      402,
      `Unlock Guild Performance Analytics for ${ECONOMY_PRICING.guildAnalyticsUnlockStars} Stars to view detailed member scores.`,
    );
  }

  const guildSubs = db.quizSubmissions
    .filter((s) => s.guildId === guildId)
    .sort((a, b) => a.submittedAtIso.localeCompare(b.submittedAtIso));

  const memberStats = guild.members.map((m) => {
    const subs = guildSubs.filter((s) => s.uid === m.uid);
    const totalCorrect = subs.reduce((acc, s) => acc + s.score, 0);
    const totalQuestions = subs.reduce((acc, s) => acc + s.totalQuestions, 0);
    const totalIncorrect = Math.max(0, totalQuestions - totalCorrect);
    const averageScorePercent =
      totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

    let improvementDeltaPercent = 0;
    if (subs.length >= 2) {
      improvementDeltaPercent = subs[subs.length - 1].percent - subs[0].percent;
    }

    const bySubject = new Map<string, { c: number; t: number }>();
    subs.forEach((s) => {
      const prev = bySubject.get(s.subject) || { c: 0, t: 0 };
      prev.c += s.score;
      prev.t += s.totalQuestions;
      bySubject.set(s.subject, prev);
    });
    const subjectAccuracy: Record<string, number> = {};
    bySubject.forEach((val, subj) => {
      subjectAccuracy[subj] = val.t > 0 ? Math.round((val.c / val.t) * 100) : 0;
    });

    return {
      uid: m.uid,
      displayName: m.displayName,
      username: m.username,
      role: m.role,
      quizzesPlayed: subs.length,
      totalCorrect,
      totalIncorrect,
      averageScorePercent,
      improvementDeltaPercent,
      subjectAccuracy,
    };
  });

  const allPercents = guildSubs.map((s) => s.percent);
  const groupAveragePercent =
    allPercents.length > 0
      ? Math.round(allPercents.reduce((a, b) => a + b, 0) / allPercents.length)
      : 0;

  const weekMap = new Map<string, { totalPct: number; count: number }>();
  guildSubs.forEach((s) => {
    const info = getIsoWeekInfo(new Date(s.submittedAtIso));
    const entry = weekMap.get(info.weekLabel) || { totalPct: 0, count: 0 };
    entry.totalPct += s.percent;
    entry.count += 1;
    weekMap.set(info.weekLabel, entry);
  });

  const weeklyProgress = Array.from(weekMap.entries()).map(([weekLabel, v]) => ({
    weekLabel,
    averagePercent: Math.round(v.totalPct / Math.max(1, v.count)),
    submissionsCount: v.count,
  }));

  const recentSubmissions = guildSubs
    .slice(-25)
    .reverse()
    .map((s) => ({
      id: s.id,
      uid: s.uid,
      displayName: db.students[s.uid]?.displayName || 'Scholar',
      quizTitle: s.quizTitle,
      subject: s.subject,
      score: s.score,
      totalQuestions: s.totalQuestions,
      percent: s.percent,
      submittedAtIso: s.submittedAtIso,
    }));

  return {
    guildId: guild.id,
    guildName: guild.name,
    classLevel: guild.classLevel,
    groupAveragePercent,
    totalMatchesPlayed: guildSubs.length,
    weeklyProgress,
    memberStats,
    recentSubmissions,
  };
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function findQuizDefinitionAny(
  db: StoreDatabaseSchema,
  quizIdOrCode: string,
): (ServerQuizDefinition & { isCustom?: boolean; creatorUid?: string; creatorName?: string; creatorUsername?: string }) | undefined {
  const builtIn = findServerQuizById(quizIdOrCode);
  if (builtIn) return { ...builtIn, isCustom: false, creatorName: 'StudyVerse Academic' };

  const clean = quizIdOrCode.trim();
  const upper = clean.toUpperCase();
  const custom =
    db.customQuizzes[clean] ||
    Object.values(db.customQuizzes).find((q) => !q.isHidden && q.shareCode === upper);
  if (!custom || custom.isHidden) return undefined;
  return { ...custom, isCustom: true };
}

export function listAllPublicQuizzes(params?: {
  classLevel?: CircleClassLevel;
  subject?: CircleSubject;
  search?: string;
}): QuizCatalogSummary[] {
  const db = loadDbSync();
  const playsMap = new Map<string, number>();
  db.quizSubmissions.forEach((s) => {
    playsMap.set(s.quizId, (playsMap.get(s.quizId) || 0) + 1);
  });

  const builtIn: QuizCatalogSummary[] = listPublicQuizzes(params?.classLevel).map((q) => ({
    ...q,
    playsCount: playsMap.get(q.id) || 0,
  }));

  const custom: QuizCatalogSummary[] = Object.values(db.customQuizzes)
    .filter((q) => !q.isHidden && (!params?.classLevel || q.classLevel === params.classLevel))
    .map((q) => ({
      id: q.id,
      shareCode: q.shareCode,
      title: q.title,
      classLevel: q.classLevel,
      subject: q.subject,
      chapter: q.chapter,
      durationMinutes: q.durationMinutes,
      questionCount: q.questions.length,
      description: q.description,
      isCustom: true,
      creatorUid: q.creatorUid,
      creatorName: q.creatorName,
      creatorUsername: q.creatorUsername,
      playsCount: playsMap.get(q.id) || 0,
    }));

  let merged = [...custom.reverse(), ...builtIn];
  if (params?.subject) {
    merged = merged.filter((q) => q.subject === params.subject);
  }
  if (params?.search && params.search.trim()) {
    const q = params.search.trim().toLowerCase();
    merged = merged.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.chapter.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        (item.shareCode || '').toLowerCase().includes(q) ||
        (item.creatorUsername || '').toLowerCase().includes(q),
    );
  }
  return merged;
}

export function lookupPublicQuizByCodeOrId(codeOrId: string): {
  quiz: QuizCatalogSummary;
  challengers: QuizChallengerEntry[];
} {
  const db = loadDbSync();
  const found = findQuizDefinitionAny(db, codeOrId);
  if (!found) {
    throw new HttpError(404, 'No quiz found matching that Shareable Quiz ID.');
  }

  const attempts = db.quizSubmissions
    .filter((s) => s.quizId === found.id)
    .sort((a, b) => b.percent - a.percent || b.submittedAtIso.localeCompare(a.submittedAtIso));

  const challengers: QuizChallengerEntry[] = attempts.slice(0, 15).map((s) => {
    const stu = db.students[s.uid];
    return {
      uid: s.uid,
      displayName: stu?.displayName || 'Scholar',
      username: stu?.username || 'scholar',
      score: s.score,
      totalQuestions: s.totalQuestions,
      percent: s.percent,
      submittedAtIso: s.submittedAtIso,
    };
  });

  return {
    quiz: {
      id: found.id,
      shareCode: found.shareCode,
      title: found.title,
      classLevel: found.classLevel,
      subject: found.subject,
      chapter: found.chapter,
      durationMinutes: found.durationMinutes,
      questionCount: found.questions.length,
      description: found.description,
      isCustom: Boolean(found.isCustom),
      creatorUid: found.creatorUid,
      creatorName: found.creatorName || 'StudyVerse Academic',
      creatorUsername: found.creatorUsername,
      playsCount: attempts.length,
    },
    challengers,
  };
}

function generateQuizShareCode(db: StoreDatabaseSchema): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const existingCodes = new Set(Object.values(db.customQuizzes).map((q) => q.shareCode));
  for (let attempt = 0; attempt < 25; attempt += 1) {
    let suffix = '';
    for (let i = 0; i < 6; i += 1) {
      suffix += chars[crypto.randomInt(0, chars.length)];
    }
    const candidate = `SVQ-${suffix}`;
    if (!existingCodes.has(candidate)) return candidate;
  }
  return `SVQ-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

export async function createCustomQuiz(
  authUser: AuthenticatedUser,
  input: CustomQuizCreateInput,
): Promise<QuizCatalogSummary> {
  const title = (input.title || '').trim().slice(0, 120);
  const description = (input.description || '').trim().slice(0, 320);
  const chapter = (input.chapter || '').trim().slice(0, 100) || 'General Practice';
  const durationMinutes = Math.max(2, Math.min(30, Math.round(Number(input.durationMinutes) || 5)));

  if (title.length < 4 || description.length < 8) {
    throw new HttpError(400, 'Quiz title (min 4 chars) and description (min 8 chars) are required.');
  }

  const rawQuestions = Array.isArray(input.questions) ? input.questions : [];
  if (rawQuestions.length < 3 || rawQuestions.length > 10) {
    throw new HttpError(400, 'Custom quizzes must include between 3 and 10 MCQs.');
  }

  const textFieldsToModerate: string[] = [title, description, chapter];
  const sanitizedQuestions: ServerQuizQuestion[] = rawQuestions.map((q, idx) => {
    const prompt = (q?.prompt || '').trim().slice(0, 320);
    const opts = Array.isArray(q?.options) ? q.options.slice(0, 4).map((o) => String(o || '').trim().slice(0, 160)) : [];
    const correctIndex = Math.round(Number(q?.correctIndex));
    const explanation = (q?.explanation || 'Reviewed by creator.').trim().slice(0, 320);

    if (prompt.length < 5 || opts.length !== 4 || opts.some((o) => !o)) {
      throw new HttpError(400, `Question ${idx + 1} needs a clear prompt and 4 non-empty options.`);
    }
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
      throw new HttpError(400, `Question ${idx + 1} must select a valid correct option (A–D).`);
    }

    textFieldsToModerate.push(prompt, ...opts, explanation);
    return {
      id: `cq_${idx + 1}_${crypto.randomBytes(3).toString('hex')}`,
      prompt,
      options: [opts[0], opts[1], opts[2], opts[3]] as [string, string, string, string],
      correctIndex,
      explanation,
    };
  });

  validateNoYoutube(textFieldsToModerate.join(' '));
  const moderation = moderateStudyCircleText(textFieldsToModerate);
  if (moderation.isFlagged) {
    throw new HttpError(
      400,
      `Quiz content blocked by academic safety filter (${moderation.category || 'inappropriate language'}).`,
    );
  }

  const normalizedSubject = normalizeNoteSubject(input.subject);

  return withDbMutation((db) => {
    const student = db.students[authUser.uid];
    if (!student) throw new HttpError(404, 'Student registration record missing.');

    const targetClass = normalizeClassLevel(input.classLevel || student.classLevel);
    if (targetClass !== student.classLevel && !authUser.isAdmin) {
      throw new HttpError(403, `Custom quizzes can only be created inside your ${student.classLevel} World.`);
    }

    const quizId = `cqz_${crypto.randomBytes(5).toString('hex')}_${Date.now()}`;
    const shareCode = generateQuizShareCode(db);

    const record: ServerCustomQuizRecord = {
      id: quizId,
      shareCode,
      title,
      classLevel: targetClass,
      subject: normalizedSubject,
      chapter,
      durationMinutes,
      description,
      questions: sanitizedQuestions,
      creatorUid: student.uid,
      creatorName: student.displayName,
      creatorUsername: student.username,
      isHidden: false,
      createdAtIso: new Date().toISOString(),
    };

    db.customQuizzes[quizId] = record;

    return {
      id: record.id,
      shareCode: record.shareCode,
      title: record.title,
      classLevel: record.classLevel,
      subject: record.subject,
      chapter: record.chapter,
      durationMinutes: record.durationMinutes,
      questionCount: record.questions.length,
      description: record.description,
      isCustom: true,
      creatorUid: record.creatorUid,
      creatorName: record.creatorName,
      creatorUsername: record.creatorUsername,
      playsCount: 0,
    };
  });
}

function toMiniPublicUsers(db: StoreDatabaseSchema, uids: string[]): PublicMiniUser[] {
  const unique = Array.from(new Set(uids.filter(Boolean))).slice(0, 100);
  return unique.map((uid) => {
    const s = db.students[uid];
    return {
      uid,
      displayName: s?.displayName || 'StudyVerse Scholar',
      username: s?.username || uid.slice(0, 8).toLowerCase(),
    };
  });
}

export function getSocialSafetyStateForUser(uid: string): SocialSafetyState {
  const db = loadDbSync();
  const blockedUids = Array.isArray(db.blockedByUser[uid]) ? db.blockedByUser[uid] : [];
  const followingUids = Array.isArray(db.followEdges[uid]) ? db.followEdges[uid] : [];
  const followerUids = Object.entries(db.followEdges)
    .filter(([follower, targets]) => follower !== uid && Array.isArray(targets) && targets.includes(uid))
    .map(([follower]) => follower);

  return {
    uid,
    studyVerseId: formatStudyVerseId(uid),
    blockedUids,
    blockedUsers: toMiniPublicUsers(db, blockedUids),
    followers: toMiniPublicUsers(db, followerUids),
    following: toMiniPublicUsers(db, followingUids),
    followersCount: followerUids.length,
    followingCount: followingUids.length,
  };
}

export async function toggleBlockUser(
  authUser: AuthenticatedUser,
  targetUidRaw: string,
): Promise<SocialSafetyState> {
  const targetUid = sanitizeId(targetUidRaw, 'user');
  if (!targetUid || targetUid === authUser.uid) {
    throw new HttpError(400, 'You cannot block your own account.');
  }
  return withDbMutation((db) => {
    const current = Array.isArray(db.blockedByUser[authUser.uid])
      ? [...db.blockedByUser[authUser.uid]]
      : [];
    const idx = current.indexOf(targetUid);
    if (idx >= 0) {
      current.splice(idx, 1);
    } else {
      current.push(targetUid);
      // Automatically unlink mutual follow relationships on block
      if (Array.isArray(db.followEdges[authUser.uid])) {
        db.followEdges[authUser.uid] = db.followEdges[authUser.uid].filter((u) => u !== targetUid);
      }
      if (Array.isArray(db.followEdges[targetUid])) {
        db.followEdges[targetUid] = db.followEdges[targetUid].filter((u) => u !== authUser.uid);
      }
    }
    db.blockedByUser[authUser.uid] = current;
    return getSocialSafetyStateForUser(authUser.uid);
  });
}

export async function syncFollowRelation(
  authUser: AuthenticatedUser,
  targetUidRaw: string,
  following: boolean,
): Promise<SocialSafetyState> {
  const targetUid = sanitizeId(targetUidRaw, 'user');
  if (!targetUid || targetUid === authUser.uid) {
    throw new HttpError(400, 'Cannot follow your own account.');
  }
  return withDbMutation((db) => {
    const myBlocked = db.blockedByUser[authUser.uid] || [];
    const targetBlocked = db.blockedByUser[targetUid] || [];
    if (following && (myBlocked.includes(targetUid) || targetBlocked.includes(authUser.uid))) {
      throw new HttpError(403, 'Cannot follow a blocked user.');
    }
    const existing = Array.isArray(db.followEdges[authUser.uid]) ? [...db.followEdges[authUser.uid]] : [];
    const filtered = existing.filter((u) => u !== targetUid);
    if (following) {
      filtered.push(targetUid);
    }
    db.followEdges[authUser.uid] = filtered;
    return getSocialSafetyStateForUser(authUser.uid);
  });
}

export function getPublicSocialGraphForUser(targetUidRaw: string): PublicProfileSocialSummary {
  const targetUid = sanitizeId(targetUidRaw, 'user');
  const db = loadDbSync();
  const followingUids = Array.isArray(db.followEdges[targetUid]) ? db.followEdges[targetUid] : [];
  const followerUids = Object.entries(db.followEdges)
    .filter(([follower, targets]) => follower !== targetUid && Array.isArray(targets) && targets.includes(targetUid))
    .map(([follower]) => follower);

  return {
    uid: targetUid,
    studyVerseId: formatStudyVerseId(targetUid),
    followersCount: followerUids.length,
    followingCount: followingUids.length,
    followers: toMiniPublicUsers(db, followerUids),
    following: toMiniPublicUsers(db, followingUids),
  };
}

export async function startQuizSession(
  authUser: AuthenticatedUser,
  body: { quizId: string; guildId?: string },
): Promise<QuizSessionPayload> {
  return withDbMutation((db) => {
    const quiz = findQuizDefinitionAny(db, body.quizId);
    if (!quiz) throw new HttpError(404, 'Quiz not found.');

    const student = db.students[authUser.uid];
    if (!student) throw new HttpError(404, 'Student account not found.');
    if (quiz.classLevel !== student.classLevel && !authUser.isAdmin) {
      throw new HttpError(403, `Please enter quizzes for your ${student.classLevel} World.`);
    }

    let validGuildId: string | undefined;
    if (body.guildId) {
      const guild = db.guilds[body.guildId];
      if (!guild || !guild.members.some((m) => m.uid === student.uid)) {
        throw new HttpError(403, 'You must be an active member of the selected guild.');
      }
      if (guild.classLevel !== quiz.classLevel) {
        throw new HttpError(400, 'Quiz class must match your guild class world.');
      }
      validGuildId = guild.id;
    }

    const randomized = shuffleArray(quiz.questions);
    const nowMs = Date.now();
    const expiresAtMs = nowMs + quiz.durationMinutes * 60_000 + 20_000;
    const sessionId = `qses_${crypto.randomBytes(8).toString('hex')}`;

    db.quizSessions[sessionId] = {
      sessionId,
      quizId: quiz.id,
      uid: student.uid,
      guildId: validGuildId,
      questionIds: randomized.map((q) => q.id),
      createdAtMs: nowMs,
      expiresAtMs,
      completed: false,
    };

    // Keep only sanitized public question fields (NO correctIndex, NO explanation)
    const publicQuestions: QuizQuestionPublic[] = randomized.map((q) => ({
      id: q.id,
      prompt: q.prompt,
      options: q.options,
    }));

    return {
      sessionId,
      quizId: quiz.id,
      title: quiz.title,
      classLevel: quiz.classLevel,
      subject: quiz.subject,
      chapter: quiz.chapter,
      durationMinutes: quiz.durationMinutes,
      expiresAtIso: new Date(expiresAtMs).toISOString(),
      guildId: validGuildId,
      questions: publicQuestions,
    };
  });
}

export async function submitQuizSession(
  authUser: AuthenticatedUser,
  body: { sessionId: string; answers: Record<string, number> },
): Promise<QuizSubmissionResult> {
  return withDbMutation((db) => {
    const session = db.quizSessions[body.sessionId];
    if (!session || session.uid !== authUser.uid) {
      throw new HttpError(404, 'Quiz session not found for this account.');
    }
    if (session.completed) {
      throw new HttpError(409, 'This quiz session has already been graded.');
    }
    if (Date.now() > session.expiresAtMs) {
      session.completed = true;
      throw new HttpError(408, 'Quiz timer expired before submission.');
    }

    const quiz = findQuizDefinitionAny(db, session.quizId);
    if (!quiz) throw new HttpError(404, 'Quiz definition missing.');

    const questionMap = new Map<string, ServerQuizQuestion>();
    quiz.questions.forEach((q) => questionMap.set(q.id, q));

    let score = 0;
    const feedback = session.questionIds.map((qId) => {
      const q = questionMap.get(qId)!;
      const selected = typeof body.answers?.[qId] === 'number' ? Math.round(body.answers[qId]) : -1;
      const isCorrect = selected === q.correctIndex;
      if (isCorrect) score += 1;
      return {
        questionId: q.id,
        selectedIndex: selected,
        correctIndex: q.correctIndex,
        isCorrect,
        explanation: q.explanation,
      };
    });

    session.completed = true;
    const totalQuestions = session.questionIds.length;
    const percent = Math.round((score / Math.max(1, totalQuestions)) * 100);
    // Pure merit-based scoring: NEVER modified by Stars purchases
    const reputationEarned = score * 10 + (percent >= 80 ? 15 : 0);
    const guildPointsAwarded = session.guildId ? score * 8 + (percent >= 80 ? 10 : 0) : 0;

    const submissionId = `qsub_${crypto.randomBytes(6).toString('hex')}`;
    const submittedAtIso = new Date().toISOString();

    db.quizSubmissions.push({
      id: submissionId,
      quizId: quiz.id,
      quizTitle: quiz.title,
      classLevel: quiz.classLevel,
      subject: quiz.subject,
      uid: authUser.uid,
      guildId: session.guildId,
      score,
      totalQuestions,
      percent,
      submittedAtIso,
    });

    if (session.guildId && db.guilds[session.guildId]) {
      const guild = db.guilds[session.guildId];
      guild.weeklyQuizPoints += guildPointsAwarded;
      guild.totalQuizPoints += guildPointsAwarded;
      if (percent >= 80) guild.matchesWon += 1;
      const member = guild.members.find((m) => m.uid === authUser.uid);
      if (member) {
        member.quizScoreTotal += score;
        member.quizzesPlayed += 1;
      }
    }

    return {
      submissionId,
      quizId: quiz.id,
      score,
      totalQuestions,
      percent,
      reputationEarned,
      guildPointsAwarded,
      feedback,
    };
  });
}

// ============================================================================
// NOTES MARKETPLACE (PRIVATE STORAGE, PROMOTED NOTES, DUPLICATE & SUSPICIOUS LOCKS)
// ============================================================================

function validateFileMagicBytes(buffer: Buffer, claimedType: 'pdf' | 'image'): 'pdf' | 'image' {
  if (claimedType === 'pdf') {
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw new HttpError(400, 'Uploaded file failed PDF header validation.');
    }
    return 'pdf';
  }
  const isPng =
    buffer.length > 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isJpeg =
    buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp =
    buffer.length > 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (!isPng && !isJpeg && !isWebp) {
    throw new HttpError(400, 'Only genuine PNG, JPG, or WebP images are accepted.');
  }
  return 'image';
}

function toPublicMarketplaceItem(
  db: StoreDatabaseSchema,
  note: ServerNoteRecord,
  viewerUid: string | null,
  isAdmin = false,
): NoteMarketplaceItem {
  const isPromotedNow = Boolean(note.promotedUntilIso && Date.parse(note.promotedUntilIso) > Date.now());
  const viewerUnlocked =
    note.pricingType === 'free' ||
    isAdmin ||
    Boolean(viewerUid && (note.authorUid === viewerUid || note.unlockedByUids.includes(viewerUid)));
  const authorAccount = db.students[note.authorUid];

  return {
    id: note.id,
    authorUid: note.authorUid,
    authorName: note.authorName,
    authorUsername: note.authorUsername,
    originalCreatorAttribution: note.originalCreatorAttribution || `@${note.authorUsername}`,
    originSource: note.originSource || 'student_upload',
    migratedFromId: note.migratedFromId,
    isLegacyArchived: Boolean(note.isLegacyArchived),
    legacyFileUrl: note.legacyFileUrl,
    creatorOfTheWeek: Boolean(authorAccount && authorAccount.creatorOfTheWeekCount > 0),
    title: note.title,
    description: note.description,
    previewText: note.previewText,
    resourceType: note.resourceType,
    classLevel: note.classLevel,
    subject: note.subject,
    chapter: note.chapter,
    pricingType: note.pricingType,
    priceStars: note.priceStars,
    fileName: note.originalFileName,
    fileType: note.fileType,
    fileSizeBytes: note.fileSizeBytes,
    likesCount: note.likedByUids.length,
    helpfulCount: note.helpfulByUids.length,
    viewsCount: note.viewsCount,
    downloadsCount: note.downloadsCount,
    purchasesCount: note.purchasesCount,
    reportsCount: note.reportsCount || 0,
    starsEarnedByCreator: note.starsEarnedByCreator,
    promotedUntilIso: note.promotedUntilIso,
    isPromotedNow,
    moderationStatus: note.moderationStatus,
    moderationReason: note.moderationReason,
    viewerUnlocked,
    viewerLiked: Boolean(viewerUid && note.likedByUids.includes(viewerUid)),
    viewerRatedHelpful: Boolean(viewerUid && note.helpfulByUids.includes(viewerUid)),
    createdAtIso: note.createdAtIso,
  };
}

const VALID_CIRCLE_SUBJECTS: CircleSubject[] = [
  'Mathematics',
  'Science',
  'Social Science',
  'English',
  'Hindi',
  'Other',
];

const VALID_RESOURCE_TYPES: CircleResourceType[] = [
  'Handwritten Notes (PDF)',
  'Chapter-wise Notes',
  'Revision Sheets',
  'Mind Maps',
  'Important Questions',
  'Subject Summaries',
  'Handwritten Notes',
  'PDF',
  'Chapter Summary',
  'Mind Map',
  'PYQ',
  'Revision Material',
];

function normalizeNoteSubject(raw: string): CircleSubject {
  return VALID_CIRCLE_SUBJECTS.includes(raw as CircleSubject)
    ? (raw as CircleSubject)
    : 'Other';
}

function normalizeNoteResourceType(raw: string): CircleResourceType {
  return VALID_RESOURCE_TYPES.includes(raw as CircleResourceType)
    ? (raw as CircleResourceType)
    : 'Chapter-wise Notes';
}

function validateSafeLegacyUrl(raw: string): string {
  const trimmed = raw.trim().slice(0, 1000);
  if (!trimmed) {
    throw new HttpError(400, 'Legacy file URL is empty.');
  }
  validateNoYoutube(trimmed);
  if (trimmed.startsWith('/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new HttpError(400, 'Only http/https or relative local paths are allowed for migrated note files.');
    }
    return parsed.toString();
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, 'Invalid legacy file URL format.');
  }
}

export function listMarketplaceNotes(params: {
  viewerUid: string | null;
  isAdmin?: boolean;
  classLevel?: CircleClassLevel;
  subject?: CircleSubject;
}): NoteMarketplaceItem[] {
  const db = loadDbSync();
  const visible = Object.values(db.notes).filter((n) => {
    if (!params.isAdmin) {
      if (n.isLegacyArchived) return false;
      if (n.moderationStatus === 'removed' || n.moderationStatus === 'rejected') return false;
      const isAuthor = Boolean(params.viewerUid && n.authorUid === params.viewerUid);
      if (n.moderationStatus !== 'approved' && !isAuthor) return false;
    }
    if (params.classLevel && n.classLevel !== params.classLevel) return false;
    if (params.subject && n.subject !== params.subject) return false;
    return true;
  });

  // Ranking respects Promoted Notes inside matching class/subject ONLY when approved & non-flagged,
  // without guaranteeing #1 over high-rated relevance or overriding moderation.
  return visible
    .map((n) => toPublicMarketplaceItem(db, n, params.viewerUid, params.isAdmin))
    .sort((a, b) => {
      const aQualScore =
        a.likesCount * 2 +
        a.helpfulCount * 3 +
        (a.isPromotedNow && a.moderationStatus === 'approved' ? 6 : 0);
      const bQualScore =
        b.likesCount * 2 +
        b.helpfulCount * 3 +
        (b.isPromotedNow && b.moderationStatus === 'approved' ? 6 : 0);
      return bQualScore - aQualScore || b.createdAtIso.localeCompare(a.createdAtIso);
    });
}

export async function uploadMarketplaceNote(
  authUser: AuthenticatedUser,
  meta: {
    title: string;
    description: string;
    previewText: string;
    resourceType: CircleResourceType;
    classLevel: CircleClassLevel;
    subject: CircleSubject;
    chapter: string;
    pricingType: 'free' | 'premium';
    priceStars: number;
    claimedFileType: 'pdf' | 'image';
    originalFileName: string;
  },
  fileBuffer: Buffer,
): Promise<NoteMarketplaceItem> {
  const title = meta.title.trim().slice(0, 140);
  const description = meta.description.trim().slice(0, 1200);
  const previewText = meta.previewText.trim().slice(0, 420);
  validateNoYoutube(`${title} ${description} ${previewText} ${meta.chapter}`);

  if (title.length < 4 || description.length < 10) {
    throw new HttpError(400, 'Note title (min 4 chars) and description (min 10 chars) are required.');
  }

  const verifiedType = validateFileMagicBytes(fileBuffer, meta.claimedFileType);
  const maxBytes = verifiedType === 'pdf' ? 10 * 1024 * 1024 : 4 * 1024 * 1024;
  if (fileBuffer.length > maxBytes) {
    throw new HttpError(400, `File exceeds maximum allowed size for ${verifiedType.toUpperCase()}.`);
  }

  const normalizedSubject = normalizeNoteSubject(meta.subject);
  const normalizedResourceType = normalizeNoteResourceType(meta.resourceType);
  const contentSha256 = crypto.createHash('sha256').update(fileBuffer).digest('hex');
  const textSignature = `${meta.classLevel}|${normalizedSubject}|${title.toLowerCase().replace(/[^a-z0-9]/g, '')}`;

  return withDbMutation((db) => {
    const student = db.students[authUser.uid];
    if (!student) throw new HttpError(404, 'Student registration record missing.');

    const targetClass = normalizeClassLevel(meta.classLevel);
    if (targetClass !== student.classLevel && !authUser.isAdmin) {
      throw new HttpError(403, `Notes can only be published to your ${student.classLevel} World.`);
    }

    const duplicateMatch = Object.values(db.notes).find(
      (n) =>
        n.moderationStatus !== 'removed' &&
        n.moderationStatus !== 'rejected' &&
        !n.isLegacyArchived &&
        (n.contentSha256 === contentSha256 || n.textSignature === textSignature),
    );

    const noteId = `note_${crypto.randomBytes(6).toString('hex')}_${Date.now()}`;
    const ext = verifiedType === 'pdf' ? '.pdf' : '.img';
    const storedFileName = `${noteId}${ext}`;

    ensureStorageDirectories();
    fs.writeFileSync(path.join(PRIVATE_NOTES_DIR, storedFileName), fileBuffer);

    const pricingType = meta.pricingType === 'premium' ? 'premium' : 'free';
    const priceStars =
      pricingType === 'premium' ? Math.max(5, Math.min(500, Math.round(meta.priceStars || 20))) : 0;

    const initialStatus: NoteModerationStatus = duplicateMatch
      ? 'flagged_duplicate'
      : authUser.isAdmin
        ? 'approved'
        : 'pending_approval';

    const record: ServerNoteRecord = {
      id: noteId,
      authorUid: student.uid,
      authorName: student.displayName,
      authorUsername: student.username,
      originalCreatorAttribution: `@${student.username}`,
      originSource: 'student_upload',
      title,
      description,
      previewText:
        previewText ||
        description.slice(0, 220) + (description.length > 220 ? '...' : ''),
      resourceType: normalizedResourceType,
      classLevel: targetClass,
      subject: normalizedSubject,
      chapter: meta.chapter.trim().slice(0, 120) || 'General',
      pricingType,
      priceStars,
      storedFileName,
      originalFileName: path.basename(meta.originalFileName || `studyverse_note${ext}`).slice(0, 120),
      fileType: verifiedType,
      fileSizeBytes: fileBuffer.length,
      contentSha256,
      textSignature,
      likedByUids: [],
      helpfulByUids: [],
      unlockedByUids: [student.uid],
      likeTimestampsMs: [],
      viewsCount: 0,
      downloadsCount: 0,
      purchasesCount: 0,
      reportsCount: 0,
      starsEarnedByCreator: 0,
      promotedUntilIso: null,
      moderationStatus: initialStatus,
      moderationReason: duplicateMatch
        ? `Automatic duplicate check matched existing note "${duplicateMatch.title}". Held from rewards pending review.`
        : initialStatus === 'pending_approval'
          ? 'Submitted by student; awaiting Admin moderation approval.'
          : undefined,
      createdAtIso: new Date().toISOString(),
    };

    db.notes[noteId] = record;
    return toPublicMarketplaceItem(db, record, authUser.uid, authUser.isAdmin);
  });
}

export async function unlockPremiumNoteWithStars(
  authUser: AuthenticatedUser,
  noteId: string,
): Promise<{ note: NoteMarketplaceItem; wallet: WalletSummary }> {
  return withDbMutation((db) => {
    const note = db.notes[noteId];
    if (!note || note.moderationStatus === 'removed') {
      throw new HttpError(404, 'Note not found.');
    }
    if (note.pricingType === 'free' || note.authorUid === authUser.uid) {
      return {
        note: toPublicMarketplaceItem(db, note, authUser.uid, authUser.isAdmin),
        wallet: buildWalletSummary(db, authUser.uid),
      };
    }
    if (note.unlockedByUids.includes(authUser.uid)) {
      return {
        note: toPublicMarketplaceItem(db, note, authUser.uid, authUser.isAdmin),
        wallet: buildWalletSummary(db, authUser.uid),
      };
    }

    deductStarsFromWallet(
      db,
      authUser.uid,
      note.priceStars,
      'note_purchase_spend',
      `Unlocked premium note "${note.title}"`,
      note.id,
    );

    note.unlockedByUids.push(authUser.uid);
    note.purchasesCount += 1;
    note.starsEarnedByCreator += note.priceStars;

    const creatorWallet = getOrCreateWalletInternal(db, note.authorUid);
    creatorWallet.earnedStars += note.priceStars;
    appendTransaction(db, {
      uid: note.authorUid,
      kind: 'note_sale_earning',
      currency: 'stars',
      balanceBucket: 'earnedStars',
      delta: note.priceStars,
      description: `Student unlocked premium note "${note.title}"`,
      referenceId: note.id,
    });

    return {
      note: toPublicMarketplaceItem(db, note, authUser.uid, authUser.isAdmin),
      wallet: buildWalletSummary(db, authUser.uid),
    };
  });
}

export async function promoteMarketplaceNote7Days(
  authUser: AuthenticatedUser,
  noteId: string,
): Promise<{ note: NoteMarketplaceItem; wallet: WalletSummary }> {
  return withDbMutation((db) => {
    const note = db.notes[noteId];
    if (!note || note.moderationStatus === 'removed') {
      throw new HttpError(404, 'Note not found.');
    }
    if (note.authorUid !== authUser.uid && !authUser.isAdmin) {
      throw new HttpError(403, 'Only the note creator can promote their uploaded note.');
    }
    if (note.moderationStatus !== 'approved') {
      throw new HttpError(400, 'Flagged or moderated notes cannot be promoted.');
    }

    deductStarsFromWallet(
      db,
      authUser.uid,
      ECONOMY_PRICING.promoteNote7DaysStars,
      'note_promote_spend',
      `Promoted "${note.title}" for 7 days in ${note.classLevel} ${note.subject}`,
      note.id,
    );

    const baseMs =
      note.promotedUntilIso && Date.parse(note.promotedUntilIso) > Date.now()
        ? Date.parse(note.promotedUntilIso)
        : Date.now();
    note.promotedUntilIso = new Date(baseMs + 7 * 24 * 60 * 60 * 1000).toISOString();

    return {
      note: toPublicMarketplaceItem(db, note, authUser.uid, authUser.isAdmin),
      wallet: buildWalletSummary(db, authUser.uid),
    };
  });
}

export async function reactToMarketplaceNote(
  authUser: AuthenticatedUser,
  noteId: string,
  action: 'like' | 'helpful',
): Promise<NoteMarketplaceItem> {
  return withDbMutation((db) => {
    const note = db.notes[noteId];
    if (!note || note.moderationStatus === 'removed') {
      throw new HttpError(404, 'Note not found.');
    }
    if (note.authorUid === authUser.uid) {
      throw new HttpError(400, 'Creators cannot like or rate their own uploaded note.');
    }

    if (action === 'like') {
      const idx = note.likedByUids.indexOf(authUser.uid);
      if (idx >= 0) {
        note.likedByUids.splice(idx, 1);
      } else {
        note.likedByUids.push(authUser.uid);
        const now = Date.now();
        note.likeTimestampsMs = note.likeTimestampsMs.filter((ts) => now - ts < 60_000);
        note.likeTimestampsMs.push(now);
        // Suspicious spike detection: >= 10 distinct likes inside 60s on a new note
        if (note.likeTimestampsMs.length >= 10 && note.moderationStatus === 'approved') {
          note.moderationStatus = 'flagged_suspicious';
          note.moderationReason = 'Abnormal like burst detected within 60 seconds; flagged for Admin audit.';
          const author = db.students[note.authorUid];
          if (author) author.suspiciousFlagsCount += 1;
        }
      }
    } else {
      const idx = note.helpfulByUids.indexOf(authUser.uid);
      if (idx >= 0) {
        note.helpfulByUids.splice(idx, 1);
      } else {
        note.helpfulByUids.push(authUser.uid);
      }
    }

    return toPublicMarketplaceItem(db, note, authUser.uid, authUser.isAdmin);
  });
}

export async function authorizePrivateNoteDownload(
  authUser: AuthenticatedUser | undefined,
  noteId: string,
): Promise<{
  filePath?: string;
  externalUrl?: string;
  fileName: string;
  mimeType: string;
}> {
  return withDbMutation((db) => {
    const note = db.notes[noteId];
    if (!note || note.moderationStatus === 'removed') {
      throw new HttpError(404, 'Study note not found.');
    }
    const isAuthor = Boolean(authUser && note.authorUid === authUser.uid);
    const isPurchased = Boolean(authUser && note.unlockedByUids.includes(authUser.uid));
    const isAdmin = Boolean(authUser?.isAdmin);

    if (note.isLegacyArchived && !isAuthor && !isPurchased && !isAdmin) {
      throw new HttpError(403, 'This legacy note has been archived from public access.');
    }

    if (note.moderationStatus !== 'approved' && !isAuthor && !isAdmin && !(note.isLegacyArchived && isPurchased)) {
      throw new HttpError(
        403,
        'This note is awaiting Admin review or has been held by moderation.',
      );
    }

    if (note.pricingType === 'premium' && !isAuthor && !isPurchased && !isAdmin) {
      throw new HttpError(
        403,
        'Unlock this premium note with StudyVerse Stars before downloading the full file.',
      );
    }

    if (!note.storedFileName && note.legacyFileUrl) {
      note.viewsCount += 1;
      note.downloadsCount += 1;
      return {
        externalUrl: note.legacyFileUrl,
        fileName: note.originalFileName,
        mimeType: note.fileType === 'pdf' ? 'application/pdf' : 'image/jpeg',
      };
    }

    const safeFileName = path.basename(note.storedFileName);
    const resolvedPath = path.resolve(PRIVATE_NOTES_DIR, safeFileName);
    if (!resolvedPath.startsWith(PRIVATE_NOTES_DIR) || !fs.existsSync(resolvedPath)) {
      throw new HttpError(404, 'Stored note file unavailable.');
    }

    note.viewsCount += 1;
    note.downloadsCount += 1;

    return {
      filePath: resolvedPath,
      fileName: note.originalFileName,
      mimeType: note.fileType === 'pdf' ? 'application/pdf' : 'image/jpeg',
    };
  });
}

// ============================================================================
// WEEKLY TOP 10 CREATOR REWARDS (30 / 25 / 20 / 15 / 10%) & ADMIN REVIEW
// ============================================================================

function computeNoteWeightedCreatorScore(notes: ServerNoteRecord[]) {
  const validNotes = notes.filter((n) => n.moderationStatus === 'approved');
  const flaggedCount = notes.filter((n) => n.moderationStatus !== 'approved').length;

  const avgTextRichness =
    validNotes.length > 0
      ? validNotes.reduce((acc, n) => acc + Math.min(1, (n.description.length + n.previewText.length) / 500), 0) /
        validNotes.length
      : 0;
  const qualityScore = Math.min(30, Math.round((validNotes.length * 6 + avgTextRichness * 14) * 10) / 10);

  const originalityRatio = notes.length > 0 ? validNotes.length / notes.length : 0;
  const originalityScore = Math.min(25, Math.round(originalityRatio * 25 * 10) / 10);

  const totalLikes = validNotes.reduce((acc, n) => acc + n.likedByUids.length, 0);
  const genuineLikesScore = Math.min(20, Math.round(Math.min(1, totalLikes / 25) * 20 * 10) / 10);

  const totalHelpful = validNotes.reduce((acc, n) => acc + n.helpfulByUids.length, 0);
  const helpfulRatingsScore = Math.min(15, Math.round(Math.min(1, totalHelpful / 15) * 15 * 10) / 10);

  const accuracyModerationScore =
    flaggedCount === 0 && validNotes.length > 0 ? 10 : Math.max(0, 10 - flaggedCount * 5);

  const totalWeightedScore = Number(
    (
      qualityScore +
      originalityScore +
      genuineLikesScore +
      helpfulRatingsScore +
      accuracyModerationScore
    ).toFixed(1),
  );

  return {
    totalLikes,
    totalHelpful,
    validCount: validNotes.length,
    breakdown: {
      qualityScore,
      originalityScore,
      genuineLikesScore,
      helpfulRatingsScore,
      accuracyModerationScore,
      totalWeightedScore,
    },
  };
}

export function buildWeeklyCreatorLeaderboard(weekIdInput?: string): WeeklyRewardCycle {
  const db = loadDbSync();
  const { weekId, weekLabel } = weekIdInput
    ? { weekId: weekIdInput, weekLabel: weekIdInput }
    : getIsoWeekInfo();

  const existing = db.weeklyCycles[weekId];
  if (existing && existing.status === 'finalized') {
    return existing;
  }

  const classes: Record<CircleClassLevel, WeeklyCreatorEntry[]> = {
    'Class 8': [],
    'Class 9': [],
    'Class 10': [],
    'Class 11': [],
  };

  for (const cls of CIRCLE_CLASS_WORLDS) {
    const classNotes = Object.values(db.notes).filter((n) => n.classLevel === cls);
    const notesByAuthor = new Map<string, ServerNoteRecord[]>();
    classNotes.forEach((n) => {
      const list = notesByAuthor.get(n.authorUid) || [];
      list.push(n);
      notesByAuthor.set(n.authorUid, list);
    });

    const scored = Array.from(notesByAuthor.entries())
      .map(([uid, authorNotes]) => {
        const student = db.students[uid];
        if (!student || student.moderationStatus === 'banned' || student.moderationStatus === 'suspended') {
          return null;
        }
        const computed = computeNoteWeightedCreatorScore(authorNotes);
        if (computed.validCount === 0) return null;
        return {
          uid,
          displayName: student.displayName,
          username: student.username,
          classLevel: cls,
          notesPublishedCount: computed.validCount,
          genuineLikesCount: computed.totalLikes,
          helpfulRatingsCount: computed.totalHelpful,
          breakdown: computed.breakdown,
          creatorOfTheWeek: student.creatorOfTheWeekCount > 0,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort(
        (a, b) =>
          b.breakdown.totalWeightedScore - a.breakdown.totalWeightedScore ||
          b.helpfulRatingsCount - a.helpfulRatingsCount,
      )
      .slice(0, ECONOMY_PRICING.weeklyCreatorsPerClass);

    classes[cls] = scored.map((entry, idx) => ({
      rank: idx + 1,
      ...entry,
      rewardAmountInr: ECONOMY_PRICING.weeklyCreatorRewardInr,
      rewardStatus: existing?.status === 'finalized' ? 'confirmed' : 'pending_review',
    }));
  }

  return {
    weekId,
    weekLabel: existing?.weekLabel || weekLabel,
    status: existing?.status || 'pending_admin_review',
    disputeNote: existing?.disputeNote,
    classes,
  };
}

// ============================================================================
// CREATOR DASHBOARD & MINOR-COMPLIANT PAYOUT REQUESTS
// ============================================================================

function maskDestination(raw: string, method: 'upi' | 'bank_transfer'): string {
  const clean = raw.trim();
  if (method === 'upi' && clean.includes('@')) {
    const [handle, provider] = clean.split('@');
    const prefix = handle.slice(0, 2);
    return `${prefix}***@${provider}`;
  }
  const tail = clean.slice(-4);
  return `****${tail}`;
}

export function getCreatorDashboardForUser(uid: string): CreatorDashboardStats {
  const db = loadDbSync();
  const student = db.students[uid];
  const wallet = getOrCreateWalletInternal(db, uid);
  const myNotes = Object.values(db.notes)
    .filter((n) => n.authorUid === uid && n.moderationStatus !== 'removed')
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

  const currentCycle = buildWeeklyCreatorLeaderboard();
  const classBoard = currentCycle.classes[student?.classLevel || 'Class 10'] || [];
  const myRankEntry = classBoard.find((e) => e.uid === uid);

  return {
    uid,
    classLevel: student?.classLevel || 'Class 10',
    uploadedNotesCount: myNotes.length,
    totalViews: myNotes.reduce((acc, n) => acc + n.viewsCount, 0),
    totalLikes: myNotes.reduce((acc, n) => acc + n.likedByUids.length, 0),
    totalHelpfulRatings: myNotes.reduce((acc, n) => acc + n.helpfulByUids.length, 0),
    totalPurchases: myNotes.reduce((acc, n) => acc + n.purchasesCount, 0),
    earnedStars: wallet.earnedStars,
    purchasedStars: wallet.purchasedStars,
    approvedRewardsInr: Number(wallet.rewardBalanceInr.toFixed(2)),
    pendingEarningsInr: Number(wallet.pendingEarningsInr.toFixed(2)),
    currentWeeklyRank: myRankEntry?.rank ?? null,
    currentWeeklyScore: myRankEntry?.breakdown.totalWeightedScore ?? 0,
    creatorOfTheWeekCount: student?.creatorOfTheWeekCount || 0,
    notes: myNotes.map((n) => toPublicMarketplaceItem(db, n, uid, false)),
    payouts: Object.values(db.payoutRequests)
      .filter((p) => p.uid === uid)
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso)),
  };
}

export async function createCreatorPayoutRequest(
  authUser: AuthenticatedUser,
  body: {
    amountInr: number;
    method: 'upi' | 'bank_transfer';
    destination: string;
    guardianName?: string;
    guardianRelation?: string;
    guardianConsentConfirmed?: boolean;
  },
): Promise<{ payout: PayoutRequestRecord; wallet: WalletSummary }> {
  const amount = Number(body.amountInr || 0);
  const method = body.method === 'bank_transfer' ? 'bank_transfer' : 'upi';
  const rawDest = (body.destination || '').trim();
  validateNoYoutube(rawDest);

  if (!Number.isFinite(amount) || amount < 20) {
    throw new HttpError(400, 'Minimum payout request is ₹20 from approved creator rewards.');
  }
  if (method === 'upi' && !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(rawDest)) {
    throw new HttpError(400, 'Enter a valid UPI ID (e.g. parent@okaxis).');
  }
  if (method === 'bank_transfer' && rawDest.length < 8) {
    throw new HttpError(400, 'Enter a valid bank account + IFSC reference.');
  }

  return withDbMutation((db) => {
    const student = db.students[authUser.uid];
    if (!student) throw new HttpError(404, 'Student record not found.');
    const wallet = getOrCreateWalletInternal(db, authUser.uid);

    // CRITICAL RULE: Only approved cash creator rewards (rewardBalanceInr) can be withdrawn — NEVER purchased Stars
    if (wallet.rewardBalanceInr < amount) {
      throw new HttpError(
        400,
        `Insufficient Approved Creator Rewards (₹${wallet.rewardBalanceInr}). Purchased Stars can never be withdrawn as cash.`,
      );
    }

    const isMinor = student.ageCategory === 'under_18';
    if (isMinor) {
      const gName = (body.guardianName || '').trim();
      const gRel = (body.guardianRelation || '').trim();
      if (gName.length < 2 || !gRel || !body.guardianConsentConfirmed) {
        throw new HttpError(
          400,
          'Under-18 creators must provide verified Parent/Guardian name, relationship, and consent before submitting a payout request.',
        );
      }
    }

    wallet.rewardBalanceInr = Number((wallet.rewardBalanceInr - amount).toFixed(2));
    wallet.pendingEarningsInr = Number((wallet.pendingEarningsInr + amount).toFixed(2));

    const id = `pay_${crypto.randomBytes(6).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const payout: PayoutRequestRecord = {
      id,
      uid: student.uid,
      creatorName: student.displayName,
      creatorUsername: student.username,
      amountInr: Number(amount.toFixed(2)),
      method,
      maskedDestination: maskDestination(rawDest, method),
      isMinor,
      guardianName: isMinor ? body.guardianName?.trim().slice(0, 80) : undefined,
      guardianRelation: isMinor ? body.guardianRelation?.trim().slice(0, 40) : undefined,
      guardianConsentConfirmed: isMinor ? Boolean(body.guardianConsentConfirmed) : true,
      status: 'pending_review',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    db.payoutRequests[id] = payout;
    db.payoutDestinationsPrivate[id] = { rawDestination: rawDest, method };

    appendTransaction(db, {
      uid: student.uid,
      kind: 'payout_debit_inr',
      currency: 'inr',
      balanceBucket: 'rewardBalanceInr',
      delta: -amount,
      description: `Payout request submitted (${payout.maskedDestination}) — awaiting Admin review`,
      referenceId: id,
    });

    return { payout, wallet: buildWalletSummary(db, authUser.uid) };
  });
}

// ============================================================================
// REPORTS & APPEALS
// ============================================================================

export async function submitReportOrAppeal(
  authUser: AuthenticatedUser,
  body: {
    type: ReportOrAppealRecord['type'];
    reportCategory?: ReportCategory;
    targetType: ReportOrAppealRecord['targetType'];
    targetId: string;
    reason: string;
  },
): Promise<ReportOrAppealRecord> {
  const cleanReason = (body.reason || '').trim().slice(0, 600);
  validateNoYoutube(cleanReason);
  if (cleanReason.length < 6) {
    throw new HttpError(400, 'Please describe the reason (minimum 6 characters).');
  }
  const allowedCategories: ReportCategory[] = [
    'copyright',
    'inappropriate',
    'spam',
    'inaccurate',
    'other',
  ];
  const category: ReportCategory =
    body.reportCategory && allowedCategories.includes(body.reportCategory)
      ? body.reportCategory
      : /copyright|plagiar/i.test(cleanReason)
        ? 'copyright'
        : /inappropriate|abusive|offensive|harass|slang/i.test(cleanReason)
          ? 'inappropriate'
          : 'other';

  return withDbMutation((db) => {
    const student = db.students[authUser.uid];
    const id = `rep_${crypto.randomBytes(6).toString('hex')}`;
    const sanitizedTargetId = sanitizeId(body.targetId, 'target');
    const record: ReportOrAppealRecord = {
      id,
      type: body.type,
      reportCategory: category,
      reporterUid: authUser.uid,
      reporterName: student?.displayName || authUser.email,
      targetType: body.targetType,
      targetId: sanitizedTargetId,
      reason: cleanReason,
      status: 'open',
      createdAtIso: new Date().toISOString(),
    };
    db.reportsAndAppeals[id] = record;

    if (body.targetType === 'note' && db.notes[sanitizedTargetId]) {
      const note = db.notes[sanitizedTargetId];
      note.reportsCount = (note.reportsCount || 0) + 1;
      if (category === 'copyright') {
        note.moderationStatus = 'flagged_copyright';
        note.moderationReason = 'Reported for copyright concern; held pending Admin review.';
      } else if (category === 'inappropriate') {
        note.moderationStatus = 'flagged_inappropriate';
        note.moderationReason = 'Reported for inappropriate content; held pending Admin review.';
      } else if (note.reportsCount >= 3 && note.moderationStatus === 'approved') {
        note.moderationStatus = 'flagged_suspicious';
        note.moderationReason = 'Held automatically after repeated student reports for Admin review.';
      }
    }

    return record;
  });
}

// ============================================================================
// ADMIN 13-SECTION OPERATIONS, WEEKLY CONFIRMATION, AUDITS & ENCRYPTED BACKUP
// ============================================================================

function recordAdminAudit(
  db: StoreDatabaseSchema,
  admin: AuthenticatedUser,
  action: string,
  targetType: string,
  targetId: string,
  reason: string,
  metadata?: Record<string, string | number | boolean>,
): AdminAuditLogEntry {
  if (!reason || reason.trim().length < 4) {
    throw new HttpError(400, 'A mandatory administrative reason (min 4 characters) is required.');
  }
  const entry: AdminAuditLogEntry = {
    id: `aud_${crypto.randomBytes(6).toString('hex')}`,
    adminUid: admin.uid,
    adminEmail: admin.email || AUTHORIZED_ADMIN_EMAIL,
    action,
    targetType,
    targetId,
    reason: reason.trim().slice(0, 300),
    metadata,
    createdAtIso: new Date().toISOString(),
  };
  db.adminAuditLogs.unshift(entry);
  if (db.adminAuditLogs.length > 5000) db.adminAuditLogs.length = 5000;
  return entry;
}

export function getAdminDashboardSnapshot() {
  const db = loadDbSync();
  const students = Object.values(db.students);
  const notes = Object.values(db.notes);
  const guilds = Object.values(db.guilds);
  const orders = Object.values(db.paymentOrders);
  const payouts = Object.values(db.payoutRequests);
  const reports = Object.values(db.reportsAndAppeals);

  const classBreakdown: Record<CircleClassLevel, number> = {
    'Class 8': 0,
    'Class 9': 0,
    'Class 10': 0,
    'Class 11': 0,
  };
  students.forEach((s) => {
    classBreakdown[s.classLevel] = (classBreakdown[s.classLevel] || 0) + 1;
  });

  const paidOrders = orders.filter((o) => o.status === 'paid_verified');

  const overview: AdminOverviewStats = {
    totalStudents: students.length,
    verifiedStudents: students.filter((s) => s.emailVerified).length,
    suspendedStudents: students.filter(
      (s) => s.moderationStatus === 'suspended' || s.moderationStatus === 'banned',
    ).length,
    totalGuilds: guilds.length,
    totalMarketplaceNotes: notes.length,
    flaggedNotesCount: notes.filter((n) => n.moderationStatus !== 'approved').length,
    totalQuizSubmissions: db.quizSubmissions.length,
    paidStarsOrdersCount: paidOrders.length,
    totalInrPurchased: paidOrders.reduce((acc, o) => acc + o.inrAmount, 0),
    pendingPayoutsCount: payouts.filter((p) => p.status === 'pending_review').length,
    openReportsCount: reports.filter((r) => r.status === 'open').length,
    weeklyRewardPoolInr:
      ECONOMY_PRICING.weeklyCreatorRewardInr *
      ECONOMY_PRICING.weeklyCreatorsPerClass *
      CIRCLE_CLASS_WORLDS.length,
    classBreakdown,
  };

  return {
    overview,
    students: students.map((s) => ({
      ...s,
      wallet: buildWalletSummary(db, s.uid),
    })),
    guilds,
    notes: notes.map((n) => toPublicMarketplaceItem(db, n, null, true)),
    orders: orders.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso)),
    transactions: db.transactions.slice(0, 250),
    weeklyCycle: buildWeeklyCreatorLeaderboard(),
    payouts: payouts.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso)),
    reports: reports.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso)),
    auditLogs: db.adminAuditLogs.slice(0, 250),
    archivedLegacyFirestoreIds: db.archivedLegacyFirestoreIds || [],
  };
}

export async function adminModerateStudent(
  admin: AuthenticatedUser,
  uid: string,
  body: {
    action: 'warn' | 'suspend' | 'ban' | 'restore' | 'change_class';
    classLevel?: CircleClassLevel;
    reason: string;
  },
) {
  return withDbMutation((db) => {
    const student = db.students[uid];
    if (!student) throw new HttpError(404, 'Student not found.');

    recordAdminAudit(db, admin, `student_${body.action}`, 'student', uid, body.reason);

    if (body.action === 'warn') {
      student.warningCount += 1;
      student.moderationStatus = 'warned';
      student.moderationReason = body.reason;
    } else if (body.action === 'suspend') {
      student.moderationStatus = 'suspended';
      student.moderationReason = body.reason;
      student.sessionsValidAfterMs = Date.now();
    } else if (body.action === 'ban') {
      student.moderationStatus = 'banned';
      student.moderationReason = body.reason;
      student.sessionsValidAfterMs = Date.now();
    } else if (body.action === 'restore') {
      student.moderationStatus = 'active';
      student.moderationReason = undefined;
    } else if (body.action === 'change_class' && body.classLevel) {
      student.classLevel = normalizeClassLevel(body.classLevel);
    }
    student.updatedAtIso = new Date().toISOString();
    return student;
  });
}

export async function adminAdjustStars(
  admin: AuthenticatedUser,
  uid: string,
  body: { deltaStars: number; bucket: 'purchasedStars' | 'earnedStars'; reason: string },
) {
  const delta = Math.round(body.deltaStars || 0);
  if (!delta) throw new HttpError(400, 'Non-zero Stars delta required.');
  return withDbMutation((db) => {
    const student = db.students[uid];
    if (!student) throw new HttpError(404, 'Student not found.');
    const wallet = getOrCreateWalletInternal(db, uid);
    recordAdminAudit(db, admin, 'stars_manual_adjustment', 'wallet', uid, body.reason, {
      deltaStars: delta,
      bucket: body.bucket,
    });

    if (body.bucket === 'purchasedStars') {
      wallet.purchasedStars = Math.max(0, wallet.purchasedStars + delta);
    } else {
      wallet.earnedStars = Math.max(0, wallet.earnedStars + delta);
    }
    appendTransaction(db, {
      uid,
      kind: 'admin_adjustment',
      currency: 'stars',
      balanceBucket: body.bucket,
      delta,
      description: `Admin adjustment: ${body.reason.trim()}`,
    });
    return buildWalletSummary(db, uid);
  });
}

const ALLOWED_ADMIN_NOTE_STATUSES: NoteModerationStatus[] = [
  'pending_approval',
  'approved',
  'rejected',
  'flagged_copyright',
  'flagged_inappropriate',
  'flagged_duplicate',
  'flagged_suspicious',
  'removed',
];

export async function adminModerateNote(
  admin: AuthenticatedUser,
  noteId: string,
  body: {
    moderationStatus: NoteModerationStatus;
    reason: string;
    isLegacyArchived?: boolean;
  },
) {
  if (!ALLOWED_ADMIN_NOTE_STATUSES.includes(body.moderationStatus)) {
    throw new HttpError(400, 'Unsupported note moderation status.');
  }
  return withDbMutation((db) => {
    const note = db.notes[noteId];
    if (!note) throw new HttpError(404, 'Note not found.');
    recordAdminAudit(
      db,
      admin,
      `note_${body.moderationStatus}`,
      'note',
      noteId,
      body.reason,
    );
    note.moderationStatus = body.moderationStatus;
    note.moderationReason = body.reason;
    if (typeof body.isLegacyArchived === 'boolean') {
      note.isLegacyArchived = body.isLegacyArchived;
    }
    if (!note.originalCreatorAttribution && note.authorUsername) {
      note.originalCreatorAttribution = `@${note.authorUsername}`;
    }
    return toPublicMarketplaceItem(db, note, null, true);
  });
}

export async function adminMigrateLegacyNote(
  admin: AuthenticatedUser,
  body: {
    sourceSystem: 'store' | 'firestore_circle_library';
    legacyId: string;
    action: 'archive_only' | 'migrate_to_library';
    title?: string;
    description?: string;
    previewText?: string;
    classLevel?: CircleClassLevel;
    subject?: CircleSubject;
    chapter?: string;
    resourceType?: CircleResourceType;
    originalCreatorAttribution?: string;
    authorUid?: string;
    authorName?: string;
    authorUsername?: string;
    pricingType?: 'free' | 'premium';
    priceStars?: number;
    legacyFileUrl?: string;
    fileType?: 'pdf' | 'image';
    fileName?: string;
    reason: string;
  },
): Promise<{
  archivedLegacyFirestoreIds: string[];
  migratedNote: NoteMarketplaceItem | null;
}> {
  const legacyId = sanitizeId(body.legacyId || '', 'legacy');
  const action = body.action === 'migrate_to_library' ? 'migrate_to_library' : 'archive_only';

  return withDbMutation((db) => {
    recordAdminAudit(
      db,
      admin,
      action === 'migrate_to_library' ? 'note_legacy_migrated' : 'note_legacy_archived',
      body.sourceSystem,
      legacyId,
      body.reason,
    );

    if (body.sourceSystem === 'firestore_circle_library') {
      if (!db.archivedLegacyFirestoreIds.includes(legacyId)) {
        db.archivedLegacyFirestoreIds.push(legacyId);
      }
    }

    const existingStoreNote = body.sourceSystem === 'store' ? db.notes[legacyId] : undefined;
    if (existingStoreNote) {
      existingStoreNote.isLegacyArchived = true;
    }

    if (action === 'archive_only') {
      return {
        archivedLegacyFirestoreIds: db.archivedLegacyFirestoreIds,
        migratedNote: null,
      };
    }

    const sourceTitle = (body.title || existingStoreNote?.title || '').trim().slice(0, 140);
    const sourceDesc = (body.description || existingStoreNote?.description || '').trim().slice(0, 1200);
    if (sourceTitle.length < 4 || sourceDesc.length < 6) {
      throw new HttpError(400, 'Migrated note requires valid title and description.');
    }
    validateNoYoutube(`${sourceTitle} ${sourceDesc} ${body.chapter || ''}`);

    const cleanUsername = (
      body.authorUsername ||
      existingStoreNote?.authorUsername ||
      'studyverse_creator'
    )
      .replace(/[^a-zA-Z0-9_]/g, '')
      .slice(0, 40) || 'studyverse_creator';

    const cleanAuthorName = (
      body.authorName ||
      existingStoreNote?.authorName ||
      cleanUsername
    ).trim().slice(0, 60);

    const attribution = (
      body.originalCreatorAttribution ||
      existingStoreNote?.originalCreatorAttribution ||
      `@${cleanUsername}`
    ).trim().slice(0, 80);

    let storedFileName = '';
    let safeLegacyFileUrl: string | undefined;
    if (existingStoreNote && existingStoreNote.storedFileName) {
      const srcPath = path.resolve(PRIVATE_NOTES_DIR, path.basename(existingStoreNote.storedFileName));
      if (srcPath.startsWith(PRIVATE_NOTES_DIR) && fs.existsSync(srcPath)) {
        const newNoteId = `note_mig_${crypto.randomBytes(5).toString('hex')}_${Date.now()}`;
        const ext = existingStoreNote.fileType === 'pdf' ? '.pdf' : '.img';
        storedFileName = `${newNoteId}${ext}`;
        fs.copyFileSync(srcPath, path.join(PRIVATE_NOTES_DIR, storedFileName));
      }
    }
    if (!storedFileName && body.legacyFileUrl) {
      safeLegacyFileUrl = validateSafeLegacyUrl(body.legacyFileUrl);
    }

    const newNoteId = storedFileName
      ? storedFileName.replace(/\.(pdf|img)$/, '')
      : `note_mig_${crypto.randomBytes(5).toString('hex')}_${Date.now()}`;

    const targetClass = normalizeClassLevel(
      body.classLevel || existingStoreNote?.classLevel || 'Class 10',
    );
    const targetSubject = normalizeNoteSubject(
      body.subject || existingStoreNote?.subject || 'Other',
    );
    const targetType = normalizeNoteResourceType(
      body.resourceType || existingStoreNote?.resourceType || 'Chapter-wise Notes',
    );
    const pricingType = body.pricingType === 'premium' ? 'premium' : 'free';
    const priceStars =
      pricingType === 'premium'
        ? Math.max(5, Math.min(500, Math.round(body.priceStars || 20)))
        : 0;

    const migratedRecord: ServerNoteRecord = {
      id: newNoteId,
      authorUid: body.authorUid || existingStoreNote?.authorUid || admin.uid,
      authorName: cleanAuthorName,
      authorUsername: cleanUsername,
      originalCreatorAttribution: attribution,
      originSource: 'legacy_migrated',
      migratedFromId: legacyId,
      isLegacyArchived: false,
      legacyFileUrl: safeLegacyFileUrl,
      title: sourceTitle,
      description: sourceDesc,
      previewText: (body.previewText || existingStoreNote?.previewText || sourceDesc.slice(0, 220)).slice(0, 420),
      resourceType: targetType,
      classLevel: targetClass,
      subject: targetSubject,
      chapter: (body.chapter || existingStoreNote?.chapter || 'General').trim().slice(0, 120),
      pricingType,
      priceStars,
      storedFileName,
      originalFileName: path
        .basename(body.fileName || existingStoreNote?.originalFileName || 'migrated_study_notes.pdf')
        .slice(0, 120),
      fileType: body.fileType || existingStoreNote?.fileType || 'pdf',
      fileSizeBytes: existingStoreNote?.fileSizeBytes || 102400,
      contentSha256: existingStoreNote?.contentSha256 || `mig_${legacyId}`,
      textSignature: `${targetClass}|${targetSubject}|${sourceTitle.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      likedByUids: [],
      helpfulByUids: [],
      unlockedByUids: [body.authorUid || existingStoreNote?.authorUid || admin.uid],
      likeTimestampsMs: [],
      viewsCount: 0,
      downloadsCount: 0,
      purchasesCount: 0,
      reportsCount: 0,
      starsEarnedByCreator: 0,
      promotedUntilIso: null,
      moderationStatus: 'approved',
      moderationReason: `Migrated from ${body.sourceSystem} (${legacyId}) by Admin with original creator attribution (${attribution}).`,
      createdAtIso: new Date().toISOString(),
    };

    db.notes[newNoteId] = migratedRecord;
    return {
      archivedLegacyFirestoreIds: db.archivedLegacyFirestoreIds,
      migratedNote: toPublicMarketplaceItem(db, migratedRecord, admin.uid, true),
    };
  });
}

export async function adminManageGuild(
  admin: AuthenticatedUser,
  guildId: string,
  body: { action: 'freeze' | 'unfreeze' | 'reset_weekly_points'; reason: string },
) {
  return withDbMutation((db) => {
    const guild = db.guilds[guildId];
    if (!guild) throw new HttpError(404, 'Guild not found.');
    recordAdminAudit(db, admin, `guild_${body.action}`, 'guild', guildId, body.reason);
    if (body.action === 'freeze') guild.isFrozen = true;
    if (body.action === 'unfreeze') guild.isFrozen = false;
    if (body.action === 'reset_weekly_points') guild.weeklyQuizPoints = 0;
    return guild;
  });
}

export async function adminConfirmWeeklyCreatorRewards(
  admin: AuthenticatedUser,
  body: { weekId?: string; action: 'confirm_winners' | 'dispute_hold'; reason: string },
) {
  return withDbMutation((db) => {
    const cycle = buildWeeklyCreatorLeaderboard(body.weekId);
    if (db.weeklyCycles[cycle.weekId]?.status === 'finalized') {
      throw new HttpError(409, `Weekly rewards for ${cycle.weekId} have already been finalized.`);
    }

    recordAdminAudit(
      db,
      admin,
      `weekly_rewards_${body.action}`,
      'weekly_cycle',
      cycle.weekId,
      body.reason,
    );

    if (body.action === 'dispute_hold') {
      cycle.status = 'pending_admin_review';
      cycle.disputeNote = body.reason;
      db.weeklyCycles[cycle.weekId] = cycle;
      return cycle;
    }

    // Confirm winners & credit ₹20 Approved Creator Rewards + Creator of the Week badge
    const nowIso = new Date().toISOString();
    for (const cls of CIRCLE_CLASS_WORLDS) {
      cycle.classes[cls].forEach((entry) => {
        entry.rewardStatus = 'confirmed';
        entry.creatorOfTheWeek = true;
        const wallet = getOrCreateWalletInternal(db, entry.uid);
        wallet.rewardBalanceInr = Number(
          (wallet.rewardBalanceInr + ECONOMY_PRICING.weeklyCreatorRewardInr).toFixed(2),
        );
        const student = db.students[entry.uid];
        if (student) {
          student.creatorOfTheWeekCount += 1;
        }
        appendTransaction(db, {
          uid: entry.uid,
          kind: 'weekly_creator_reward_inr',
          currency: 'inr',
          balanceBucket: 'rewardBalanceInr',
          delta: ECONOMY_PRICING.weeklyCreatorRewardInr,
          description: `${cls} Top 10 Weekly Creator Reward (${cycle.weekLabel}, Rank #${entry.rank})`,
          referenceId: cycle.weekId,
        });
      });
    }

    cycle.status = 'finalized';
    cycle.confirmedAtIso = nowIso;
    cycle.confirmedByAdminEmail = admin.email;
    db.weeklyCycles[cycle.weekId] = cycle;
    return cycle;
  });
}

export async function adminUpdatePayoutStatus(
  admin: AuthenticatedUser,
  payoutId: string,
  body: {
    status: 'approved' | 'paid' | 'rejected' | 'disputed';
    transactionReference?: string;
    reason: string;
  },
) {
  return withDbMutation((db) => {
    const payout = db.payoutRequests[payoutId];
    if (!payout) throw new HttpError(404, 'Payout request not found.');
    if (payout.status === 'paid' && body.status !== 'disputed') {
      throw new HttpError(409, 'Paid payout cannot transition except to disputed review.');
    }

    recordAdminAudit(db, admin, `payout_${body.status}`, 'payout', payoutId, body.reason, {
      amountInr: payout.amountInr,
    });

    const wallet = getOrCreateWalletInternal(db, payout.uid);
    if (body.status === 'paid') {
      if (!body.transactionReference || body.transactionReference.trim().length < 4) {
        throw new HttpError(400, 'Transaction reference is required when marking a payout as paid.');
      }
      if (payout.status === 'pending_review' || payout.status === 'approved') {
        wallet.pendingEarningsInr = Math.max(
          0,
          Number((wallet.pendingEarningsInr - payout.amountInr).toFixed(2)),
        );
        wallet.totalWithdrawnInr = Number((wallet.totalWithdrawnInr + payout.amountInr).toFixed(2));
      }
      payout.transactionReference = body.transactionReference.trim().slice(0, 80);
    } else if (body.status === 'rejected') {
      if (payout.status === 'pending_review' || payout.status === 'approved') {
        wallet.pendingEarningsInr = Math.max(
          0,
          Number((wallet.pendingEarningsInr - payout.amountInr).toFixed(2)),
        );
        wallet.rewardBalanceInr = Number((wallet.rewardBalanceInr + payout.amountInr).toFixed(2));
        appendTransaction(db, {
          uid: payout.uid,
          kind: 'refund_reversal',
          currency: 'inr',
          balanceBucket: 'rewardBalanceInr',
          delta: payout.amountInr,
          description: `Payout returned to Approved Rewards (${body.reason.trim()})`,
          referenceId: payout.id,
        });
      }
    }

    payout.status = body.status;
    payout.adminNote = body.reason;
    payout.updatedAtIso = new Date().toISOString();
    return payout;
  });
}

export async function adminVerifyDirectUpiOrder(
  admin: AuthenticatedUser,
  orderId: string,
  body: { action: 'approve' | 'reject'; reason: string },
) {
  if (body.action !== 'approve' && body.action !== 'reject') {
    throw new HttpError(400, 'Verification action must be approve or reject.');
  }

  return withDbMutation((db) => {
    const order = db.paymentOrders[orderId];
    if (!order) {
      throw new HttpError(404, 'Payment order not found.');
    }
    if (order.status === 'paid_verified') {
      throw new HttpError(409, 'Payment order has already been verified and credited.');
    }

    const txnRef = order.submittedUtr || `ADMIN_UPI_${order.orderId}`;
    recordAdminAudit(
      db,
      admin,
      body.action === 'approve' ? 'direct_upi_order_approved' : 'direct_upi_order_rejected',
      'payment_order',
      orderId,
      body.reason,
      {
        uid: order.uid,
        inrAmount: order.inrAmount,
        starsAmount: order.starsAmount,
        utr: txnRef,
      },
    );

    if (body.action === 'reject') {
      order.status = 'failed';
      order.rejectionReason = body.reason.trim().slice(0, 200);
      return { order, wallet: buildWalletSummary(db, order.uid) };
    }

    if (order.submittedUtr && db.processedGatewayTxnIds.includes(order.submittedUtr)) {
      throw new HttpError(409, 'This UTR / UPI Reference ID was already processed.');
    }

    db.processedGatewayTxnIds.push(txnRef);
    order.status = 'paid_verified';
    order.gatewayTxnId = txnRef;
    order.verifiedAtIso = new Date().toISOString();
    order.verifiedByAdminEmail = admin.email || AUTHORIZED_ADMIN_EMAIL;
    order.rejectionReason = undefined;

    const wallet = getOrCreateWalletInternal(db, order.uid);
    wallet.purchasedStars += order.starsAmount;
    appendTransaction(db, {
      uid: order.uid,
      kind: 'stars_purchase',
      currency: 'stars',
      balanceBucket: 'purchasedStars',
      delta: order.starsAmount,
      description: `Verified UPI QR pack (${order.inrAmount} INR -> ${order.starsAmount} Stars)`,
      referenceId: txnRef,
    });

    return { order, wallet: buildWalletSummary(db, order.uid) };
  });
}

export async function adminResolveReportOrAppeal(
  admin: AuthenticatedUser,
  reportId: string,
  body: { status: 'resolved_actioned' | 'dismissed'; reason: string },
) {
  return withDbMutation((db) => {
    const rep = db.reportsAndAppeals[reportId];
    if (!rep) throw new HttpError(404, 'Report or appeal record not found.');
    recordAdminAudit(db, admin, `report_${body.status}`, rep.targetType, rep.targetId, body.reason);
    rep.status = body.status;
    rep.adminResolutionNote = body.reason;
    rep.resolvedAtIso = new Date().toISOString();
    return rep;
  });
}

export async function createEncryptedBackupSnapshot(admin: AuthenticatedUser, reason: string) {
  return withDbMutation((db) => {
    recordAdminAudit(db, admin, 'encrypted_backup_export', 'system', 'study_circle_db', reason);
    const rawSecret =
      process.env.STUDYVERSE_BACKUP_ENCRYPTION_KEY ||
      `studyverse_local_fallback_${process.env.APP_URL || 'august-xray-kk4jk'}`;
    const key = crypto.createHash('sha256').update(rawSecret).digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const plaintext = JSON.stringify(db);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return {
      algorithm: 'aes-256-gcm',
      usingConfiguredEnvKey: Boolean(process.env.STUDYVERSE_BACKUP_ENCRYPTION_KEY),
      createdAtIso: new Date().toISOString(),
      ivBase64: iv.toString('base64'),
      authTagBase64: authTag.toString('base64'),
      ciphertextBase64: encrypted.toString('base64'),
    };
  });
}

// ============================================================================
// STUDY CIRCLE MEDIA STORAGE (FALLBACK WHEN FIREBASE STORAGE BUCKET IS UNPROVISIONED)
// ============================================================================

const CIRCLE_MEDIA_DIR = path.join(PRIVATE_NOTES_DIR, 'circle_media');
const ALLOWED_MEDIA_SECTIONS = new Set(['posts', 'doubts', 'library', 'groups', 'avatars']);

function detectImageExtensionAndMime(buffer: Buffer): { ext: '.jpg' | '.png' | '.webp'; mimeType: string } | null {
  if (
    buffer.length > 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { ext: '.png', mimeType: 'image/png' };
  }
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', mimeType: 'image/jpeg' };
  }
  if (
    buffer.length > 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mimeType: 'image/webp' };
  }
  return null;
}

export async function saveCircleMediaUpload(
  authUser: AuthenticatedUser,
  params: {
    section: string;
    claimedType: 'image' | 'pdf';
    originalFileName: string;
  },
  fileBuffer: Buffer,
): Promise<{
  url: string;
  fileType: 'image' | 'pdf';
  fileName: string;
  sizeBytes: number;
}> {
  const section = ALLOWED_MEDIA_SECTIONS.has(params.section) ? params.section : 'posts';
  if (fileBuffer.length < 32) {
    throw new HttpError(400, 'Selected file is empty or unreadable.');
  }

  let ext: '.jpg' | '.png' | '.webp' | '.pdf';
  if (params.claimedType === 'pdf') {
    validateFileMagicBytes(fileBuffer, 'pdf');
    if (fileBuffer.length > 10 * 1024 * 1024) {
      throw new HttpError(400, 'PDF file exceeds the 10 MB limit.');
    }
    ext = '.pdf';
  } else {
    const detected = detectImageExtensionAndMime(fileBuffer);
    if (!detected) {
      throw new HttpError(400, 'Only genuine JPG, JPEG, PNG, or WEBP images are accepted.');
    }
    if (fileBuffer.length > 4 * 1024 * 1024) {
      throw new HttpError(400, 'Image exceeds the 4 MB storage limit.');
    }
    ext = detected.ext;
  }

  fs.mkdirSync(CIRCLE_MEDIA_DIR, { recursive: true });
  const uidPrefix = authUser.uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toLowerCase() || 'usr';
  const storedFileName = `${section}_${uidPrefix}_${crypto.randomBytes(6).toString('hex')}_${Date.now()}${ext}`;
  fs.writeFileSync(path.join(CIRCLE_MEDIA_DIR, storedFileName), fileBuffer);

  const safeOriginalName = path
    .basename(params.originalFileName || `studyverse_${section}${ext}`)
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);

  return {
    url: `/api/study-circle/media/${storedFileName}`,
    fileType: params.claimedType === 'pdf' ? 'pdf' : 'image',
    fileName: safeOriginalName || storedFileName,
    sizeBytes: fileBuffer.length,
  };
}

export function readCircleMediaFile(rawFileName: string): {
  filePath: string;
  mimeType: string;
  fileName: string;
} {
  const cleanName = path.basename(String(rawFileName || '').trim());
  if (!/^[a-z]+_[a-z0-9]+_[a-f0-9]+_[0-9]+\.(jpg|png|webp|pdf)$/.test(cleanName)) {
    throw new HttpError(404, 'Media file not found.');
  }
  const filePath = path.join(CIRCLE_MEDIA_DIR, cleanName);
  if (!fs.existsSync(filePath)) {
    throw new HttpError(404, 'Media file not found.');
  }
  const mimeType = cleanName.endsWith('.png')
    ? 'image/png'
    : cleanName.endsWith('.webp')
      ? 'image/webp'
      : cleanName.endsWith('.pdf')
        ? 'application/pdf'
        : 'image/jpeg';
  return { filePath, mimeType, fileName: cleanName };
}

