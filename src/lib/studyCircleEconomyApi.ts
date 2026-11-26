import { auth } from './firebase';
import type {
  AdminAuditLogEntry,
  AdminOverviewStats,
  CircleBoard,
  CircleClassLevel,
  CircleResourceType,
  CircleSubject,
  CreatorDashboardStats,
  CustomQuizCreateInput,
  GuildAnalyticsReport,
  GuildRecord,
  NoteMarketplaceItem,
  PaymentOrderRecord,
  PayoutRequestRecord,
  PublicProfileSocialSummary,
  QuizCatalogSummary,
  QuizChallengerEntry,
  QuizSessionPayload,
  QuizSubmissionResult,
  ReportCategory,
  ReportOrAppealRecord,
  SocialSafetyState,
  StudentEconomyAccount,
  UpiAppChoice,
  WalletSummary,
  WalletTransaction,
  WeeklyRewardCycle,
} from '../types/studyCircle';

export const SESSION_REVOKED_EVENT = 'studyverse:session-revoked';

async function getBearerHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in first to continue.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    ...(extra || {}),
  };
}

async function getOptionalBearerHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  try {
    const token = await user.getIdToken();
    return { Authorization: `Bearer ${token}` };
  } catch {
    return {};
  }
}

async function apiJson<T>(
  url: string,
  options: RequestInit & { requireAuth?: boolean } = {},
): Promise<T> {
  const { requireAuth = true, headers: customHeaders, ...rest } = options;
  const authHeaders = requireAuth
    ? await getBearerHeaders({ 'Content-Type': 'application/json' })
    : await getOptionalBearerHeaders();

  const resp = await fetch(url, {
    ...rest,
    headers: {
      ...(customHeaders || {}),
      ...authHeaders,
    },
  });

  const respContentType = (resp.headers.get('content-type') || '').toLowerCase();
  const data = respContentType.includes('application/json')
    ? ((await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        code?: string;
        error?: string;
      } & T)
    : ({} as { ok?: boolean; code?: string; error?: string } & T);

  if (!resp.ok || data.ok === false) {
    if (data.code === 'SESSION_REVOKED' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SESSION_REVOKED_EVENT));
    }
    if (resp.status === 404 && !data.error) {
      throw new Error('Requested StudyVerse service endpoint was not found (404). Please refresh and retry.');
    }
    throw new Error(data.error || `Request failed (${resp.status})`);
  }
  return data;
}

// ================= BOOTSTRAP, PROFILE CUSTOMISATION & SECURITY =================

export async function bootstrapEconomyAccount(params: {
  fullName?: string;
  username?: string;
  classLevel?: CircleClassLevel;
  board?: CircleBoard;
  ageCategory?: 'under_18' | 'adult_18_plus';
  avatarUrl?: string;
}): Promise<{ student: StudentEconomyAccount; wallet: WalletSummary }> {
  return apiJson('/api/study-circle/me/bootstrap', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function customiseEconomyProfile(params: {
  displayName?: string;
  avatarUrl?: string;
  board?: CircleBoard;
  classLevel?: CircleClassLevel;
}): Promise<{ student: StudentEconomyAccount; wallet: WalletSummary; starsCharged: number }> {
  return apiJson('/api/study-circle/me/customise-profile', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function logoutFromAllDevicesApi(): Promise<{ revokedAtMs: number }> {
  return apiJson('/api/study-circle/me/logout-all', { method: 'POST', body: '{}' });
}

export async function exportAndDeleteEconomyDataApi(): Promise<{ data: unknown }> {
  return apiJson('/api/study-circle/me/export-and-delete', { method: 'POST', body: '{}' });
}

// ================= STARS WALLET & UPI ORDERS =================

export async function fetchWalletSummaryApi(): Promise<WalletSummary> {
  const res = await apiJson<{ wallet: WalletSummary }>('/api/study-circle/wallet');
  return res.wallet;
}

export async function createStarsOrderApi(params: {
  packId: string;
  preferredApp: UpiAppChoice;
}): Promise<{
  order: PaymentOrderRecord;
  checkoutReady: boolean;
  gatewayPublicKeyId?: string;
  upiDeepLink?: string;
  qrImagePath?: string;
  merchantUpiId?: string;
  merchantName?: string;
  message: string;
}> {
  return apiJson('/api/study-circle/wallet/create-order', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function submitDirectUpiUtrApi(
  orderId: string,
  utrId: string,
): Promise<{ order: PaymentOrderRecord }> {
  return apiJson(`/api/study-circle/wallet/orders/${encodeURIComponent(orderId)}/submit-utr`, {
    method: 'POST',
    body: JSON.stringify({ utrId }),
  });
}

// ================= GUILDS & 150-STAR ANALYTICS =================

export async function fetchGuildsApi(classLevel?: CircleClassLevel): Promise<GuildRecord[]> {
  const qs = classLevel ? `?classLevel=${encodeURIComponent(classLevel)}` : '';
  const res = await apiJson<{ guilds: GuildRecord[] }>(`/api/study-circle/guilds${qs}`, {
    requireAuth: false,
  });
  return res.guilds;
}

export async function createGuildApi(params: {
  name: string;
  description: string;
  classLevel: CircleClassLevel;
  subjectFocus: string;
  bannerColor: string;
  maxMembers: number;
}): Promise<GuildRecord> {
  const res = await apiJson<{ guild: GuildRecord }>('/api/study-circle/guilds', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.guild;
}

export async function joinGuildApi(guildId: string): Promise<GuildRecord> {
  const res = await apiJson<{ guild: GuildRecord }>(
    `/api/study-circle/guilds/${encodeURIComponent(guildId)}/join`,
    { method: 'POST', body: '{}' },
  );
  return res.guild;
}

export async function updateGuildSettingsApi(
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
  return apiJson(`/api/study-circle/guilds/${encodeURIComponent(guildId)}/settings`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function postGuildFeedApi(guildId: string, body: string): Promise<GuildRecord> {
  const res = await apiJson<{ guild: GuildRecord }>(
    `/api/study-circle/guilds/${encodeURIComponent(guildId)}/feed`,
    { method: 'POST', body: JSON.stringify({ body }) },
  );
  return res.guild;
}

export async function fetchGuildAnalyticsApi(guildId: string): Promise<GuildAnalyticsReport> {
  const res = await apiJson<{ report: GuildAnalyticsReport }>(
    `/api/study-circle/guilds/${encodeURIComponent(guildId)}/analytics`,
  );
  return res.report;
}

// ================= SERVER-GRADED GUILD QUIZ BATTLES =================

export async function fetchQuizzesCatalogApi(
  classLevel?: CircleClassLevel,
  subject?: CircleSubject,
  search?: string,
): Promise<QuizCatalogSummary[]> {
  const params = new URLSearchParams();
  if (classLevel) params.set('classLevel', classLevel);
  if (subject) params.set('subject', subject);
  if (search?.trim()) params.set('search', search.trim());
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await apiJson<{ quizzes: QuizCatalogSummary[] }>(
    `/api/study-circle/quizzes${qs}`,
    { requireAuth: false },
  );
  return res.quizzes;
}

export async function lookupQuizByCodeApi(codeOrId: string): Promise<{
  quiz: QuizCatalogSummary;
  challengers: QuizChallengerEntry[];
}> {
  return apiJson(`/api/study-circle/quizzes/lookup/${encodeURIComponent(codeOrId.trim())}`, {
    requireAuth: false,
  });
}

export async function createCustomQuizApi(input: CustomQuizCreateInput): Promise<QuizCatalogSummary> {
  const res = await apiJson<{ quiz: QuizCatalogSummary }>('/api/study-circle/quizzes/custom', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.quiz;
}

export async function fetchSafetySocialStateApi(): Promise<SocialSafetyState> {
  const res = await apiJson<{ social: SocialSafetyState }>('/api/study-circle/social/me');
  return res.social;
}

export async function fetchPublicSocialGraphApi(uid: string): Promise<PublicProfileSocialSummary> {
  const res = await apiJson<{ summary: PublicProfileSocialSummary }>(
    `/api/study-circle/social/profile/${encodeURIComponent(uid)}`,
    { requireAuth: false },
  );
  return res.summary;
}

export async function toggleBlockUserApi(targetUid: string): Promise<SocialSafetyState> {
  const res = await apiJson<{ social: SocialSafetyState }>('/api/study-circle/social/block', {
    method: 'POST',
    body: JSON.stringify({ targetUid }),
  });
  return res.social;
}

export async function syncFollowSocialApi(
  targetUid: string,
  following: boolean,
): Promise<SocialSafetyState> {
  const res = await apiJson<{ social: SocialSafetyState }>('/api/study-circle/social/follow-sync', {
    method: 'POST',
    body: JSON.stringify({ targetUid, following }),
  });
  return res.social;
}

export async function startQuizSessionApi(params: {
  quizId: string;
  guildId?: string;
}): Promise<QuizSessionPayload> {
  const res = await apiJson<{ session: QuizSessionPayload }>('/api/study-circle/quizzes/start', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.session;
}

export async function submitQuizSessionApi(params: {
  sessionId: string;
  answers: Record<string, number>;
}): Promise<QuizSubmissionResult> {
  const res = await apiJson<{ result: QuizSubmissionResult }>('/api/study-circle/quizzes/submit', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.result;
}

// ================= NOTES MARKETPLACE (PRIVATE STORAGE & PROMOTION) =================

export async function fetchMarketplaceNotesApi(params?: {
  classLevel?: CircleClassLevel;
  subject?: CircleSubject;
}): Promise<NoteMarketplaceItem[]> {
  const search = new URLSearchParams();
  if (params?.classLevel) search.set('classLevel', params.classLevel);
  if (params?.subject) search.set('subject', params.subject);
  const qs = search.toString() ? `?${search.toString()}` : '';
  const res = await apiJson<{ notes: NoteMarketplaceItem[] }>(`/api/study-circle/notes${qs}`, {
    requireAuth: false,
  });
  return res.notes;
}

export async function uploadMarketplaceNoteApi(params: {
  file: File;
  title: string;
  description: string;
  previewText: string;
  resourceType: CircleResourceType;
  classLevel: CircleClassLevel;
  subject: CircleSubject;
  chapter: string;
  pricingType: 'free' | 'premium';
  priceStars: number;
}): Promise<NoteMarketplaceItem> {
  const isPdf =
    params.file.type === 'application/pdf' || params.file.name.toLowerCase().endsWith('.pdf');
  const claimedFileType = isPdf ? 'pdf' : 'image';
  const metaJson = JSON.stringify({
    title: params.title,
    description: params.description,
    previewText: params.previewText,
    resourceType: params.resourceType,
    classLevel: params.classLevel,
    subject: params.subject,
    chapter: params.chapter,
    pricingType: params.pricingType,
    priceStars: params.priceStars,
    claimedFileType,
    originalFileName: params.file.name,
  });
  const bytes = new TextEncoder().encode(metaJson);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  const metaB64 = btoa(binary);

  const authHeaders = await getBearerHeaders({
    'Content-Type': isPdf ? 'application/pdf' : params.file.type || 'image/jpeg',
    'x-note-meta-b64': metaB64,
  });
  const binaryBody = await params.file.arrayBuffer();

  const resp = await fetch('/api/study-circle/notes/upload', {
    method: 'POST',
    headers: authHeaders,
    body: binaryBody,
  });
  const respContentType = (resp.headers.get('content-type') || '').toLowerCase();
  const data = respContentType.includes('application/json')
    ? ((await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        note?: NoteMarketplaceItem;
      })
    : {};
  if (!resp.ok || !data.ok || !data.note) {
    if (resp.status === 404 && !data.error) {
      throw new Error('Note upload endpoint returned 404. Please refresh and retry.');
    }
    throw new Error(data.error || `Note upload failed (${resp.status}).`);
  }
  return data.note;
}

export async function unlockPremiumNoteApi(
  noteId: string,
): Promise<{ note: NoteMarketplaceItem; wallet: WalletSummary }> {
  return apiJson(`/api/study-circle/notes/${encodeURIComponent(noteId)}/unlock`, {
    method: 'POST',
    body: '{}',
  });
}

export async function promoteNoteApi(
  noteId: string,
): Promise<{ note: NoteMarketplaceItem; wallet: WalletSummary }> {
  return apiJson(`/api/study-circle/notes/${encodeURIComponent(noteId)}/promote`, {
    method: 'POST',
    body: '{}',
  });
}

export async function reactMarketplaceNoteApi(
  noteId: string,
  action: 'like' | 'helpful',
): Promise<NoteMarketplaceItem> {
  const res = await apiJson<{ note: NoteMarketplaceItem }>(
    `/api/study-circle/notes/${encodeURIComponent(noteId)}/react`,
    { method: 'POST', body: JSON.stringify({ action }) },
  );
  return res.note;
}

export async function fetchAuthorizedNoteResource(
  noteId: string,
): Promise<{ url: string; isObjectUrl: boolean }> {
  const headers = await getOptionalBearerHeaders();
  const resp = await fetch(`/api/study-circle/notes/${encodeURIComponent(noteId)}/file`, {
    headers,
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Unable to access study file.');
  }
  const ct = resp.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    const data = (await resp.json()) as { externalUrl?: string };
    if (data.externalUrl) {
      return { url: data.externalUrl, isObjectUrl: false };
    }
    throw new Error('Migrated note file link is unavailable.');
  }
  const blob = await resp.blob();
  return { url: URL.createObjectURL(blob), isObjectUrl: true };
}

export async function fetchAuthorizedNoteBlobUrl(noteId: string): Promise<string> {
  const res = await fetchAuthorizedNoteResource(noteId);
  return res.url;
}

// ================= WEEKLY CREATOR LEADERBOARD & CREATOR DASHBOARD =================

export async function fetchWeeklyCreatorsApi(weekId?: string): Promise<WeeklyRewardCycle> {
  const qs = weekId ? `?weekId=${encodeURIComponent(weekId)}` : '';
  const res = await apiJson<{ cycle: WeeklyRewardCycle }>(
    `/api/study-circle/leaderboards/weekly-creators${qs}`,
    { requireAuth: false },
  );
  return res.cycle;
}

export async function fetchCreatorDashboardApi(): Promise<CreatorDashboardStats> {
  const res = await apiJson<{ dashboard: CreatorDashboardStats }>(
    '/api/study-circle/creator/dashboard',
  );
  return res.dashboard;
}

export async function createPayoutRequestApi(params: {
  amountInr: number;
  method: 'upi' | 'bank_transfer';
  destination: string;
  guardianName?: string;
  guardianRelation?: string;
  guardianConsentConfirmed?: boolean;
}): Promise<{ payout: PayoutRequestRecord; wallet: WalletSummary }> {
  return apiJson('/api/study-circle/creator/payouts', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function submitReportOrAppealApi(params: {
  type: ReportOrAppealRecord['type'];
  reportCategory?: ReportCategory;
  targetType: ReportOrAppealRecord['targetType'];
  targetId: string;
  reason: string;
}): Promise<ReportOrAppealRecord> {
  const res = await apiJson<{ record: ReportOrAppealRecord }>(
    '/api/study-circle/reports-appeals',
    { method: 'POST', body: JSON.stringify(params) },
  );
  return res.record;
}

// ================= ADMIN 13-SECTION API =================

export interface AdminSnapshotPayload {
  overview: AdminOverviewStats;
  students: Array<StudentEconomyAccount & { wallet: WalletSummary }>;
  guilds: GuildRecord[];
  notes: NoteMarketplaceItem[];
  orders: PaymentOrderRecord[];
  transactions: WalletTransaction[];
  weeklyCycle: WeeklyRewardCycle;
  payouts: PayoutRequestRecord[];
  reports: ReportOrAppealRecord[];
  auditLogs: AdminAuditLogEntry[];
  archivedLegacyFirestoreIds: string[];
}

export async function adminFetchOverviewApi(): Promise<AdminSnapshotPayload> {
  return apiJson('/api/admin/study-circle/overview');
}

export async function adminModerateStudentApi(
  uid: string,
  body: {
    action: 'warn' | 'suspend' | 'ban' | 'restore' | 'change_class';
    classLevel?: CircleClassLevel;
    reason: string;
  },
) {
  return apiJson(`/api/admin/study-circle/students/${encodeURIComponent(uid)}/moderate`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function adminAdjustStarsApi(
  uid: string,
  body: { deltaStars: number; bucket: 'purchasedStars' | 'earnedStars'; reason: string },
) {
  return apiJson(`/api/admin/study-circle/stars/${encodeURIComponent(uid)}/adjust`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function adminModerateNoteApi(
  noteId: string,
  body: {
    moderationStatus: NoteMarketplaceItem['moderationStatus'];
    reason: string;
    isLegacyArchived?: boolean;
  },
) {
  return apiJson(`/api/admin/study-circle/notes/${encodeURIComponent(noteId)}/moderate`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function adminMigrateLegacyNoteApi(body: {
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
}): Promise<{
  archivedLegacyFirestoreIds: string[];
  migratedNote: NoteMarketplaceItem | null;
}> {
  return apiJson('/api/admin/study-circle/notes/migrate-legacy', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function adminManageGuildApi(
  guildId: string,
  body: { action: 'freeze' | 'unfreeze' | 'reset_weekly_points'; reason: string },
) {
  return apiJson(`/api/admin/study-circle/guilds/${encodeURIComponent(guildId)}/manage`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function adminConfirmWeeklyRewardsApi(body: {
  weekId?: string;
  action: 'confirm_winners' | 'dispute_hold';
  reason: string;
}): Promise<{ cycle: WeeklyRewardCycle }> {
  return apiJson('/api/admin/study-circle/rewards/confirm', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function adminUpdatePayoutApi(
  payoutId: string,
  body: {
    status: 'approved' | 'paid' | 'rejected' | 'disputed';
    transactionReference?: string;
    reason: string;
  },
) {
  return apiJson(`/api/admin/study-circle/payouts/${encodeURIComponent(payoutId)}/status`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function adminVerifyDirectUpiOrderApi(
  orderId: string,
  body: { action: 'approve' | 'reject'; reason: string },
) {
  return apiJson(`/api/admin/study-circle/orders/${encodeURIComponent(orderId)}/verify`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function adminResolveReportApi(
  reportId: string,
  body: { status: 'resolved_actioned' | 'dismissed'; reason: string },
) {
  return apiJson(`/api/admin/study-circle/reports/${encodeURIComponent(reportId)}/resolve`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function adminDownloadEncryptedBackupApi(reason: string): Promise<{
  backup: {
    algorithm: string;
    usingConfiguredEnvKey: boolean;
    createdAtIso: string;
    ivBase64: string;
    authTagBase64: string;
    ciphertextBase64: string;
  };
}> {
  return apiJson('/api/admin/study-circle/backup', {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}
