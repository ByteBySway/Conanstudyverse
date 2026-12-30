export type ConanClassLevel =
  | 'Class 6'
  | 'Class 7'
  | 'Class 8'
  | 'Class 9'
  | 'Class 10'
  | 'Class 11'
  | 'Class 12'
  | 'Competitive Exams';

export type ConanBoard = 'CBSE' | 'ICSE' | 'State Board' | 'Competitive';

export type ConanTheme = 'midnight' | 'obsidian' | 'graphite';

export type ConanProviderId = 'conan-neuro' | 'gemini';

export interface ConanProviderProvenance {
  providerUsed: ConanProviderId;
  modelId: string;
  modelVersion?: string;
  fallbackUsed?: boolean;
  fallbackFromProvider?: ConanProviderId | null;
}

export type ConanVariantId =
  | 'conan-flash'
  | 'conan-smart'
  | 'conan-pro'
  | 'conan-research'
  | 'conan-vision'
  | 'conan-neuro'
  | 'conan-creative';

export type ConanProfileStoredModelId =
  | 'conan-auto'
  | ConanVariantId
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-flash-lite';

export type ConanModelId = ConanProfileStoredModelId;

export interface ConanModelOption {
  id: ConanModelId;
  label: string;
  tagline: string;
  quotaTier?: 'auto' | 'swift' | 'core';
}

export interface ConanProfile {
  uid: string;
  displayName: string;
  email: string;
  selectedClass: ConanClassLevel;
  board: ConanBoard;
  themePreference: ConanTheme;
  preferredModel: ConanModelId;
  photoUrl?: string;
}

export interface ConanConversation {
  id: string;
  userId: string;
  title: string;
  lastMessagePreview: string;
  messageCount: number;
  selectedClass: string;
  model: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type ConanCoreMode = 'auto' | 'reason' | 'research' | 'vision';

export type ConanResponseDepth = 'concise' | 'balanced' | 'deep';

export interface ConanSourceCitation {
  title: string;
  url: string;
}

export interface ConanIntelligenceMeta {
  intent: string;
  mode: ConanCoreMode;
  depth: ConanResponseDepth;
  language: 'english' | 'hindi' | 'hinglish';
  variantId?: ConanVariantId;
  variantLabel?: string;
  capabilitiesUsed: string[];
  toolsUsed?: string[];
  reasoningSummary?: string;
  memoryUsedCount: number;
  reasoningTier?: string;
  sourceCount: number;
  researchFallback?: boolean;
  providerUsed?: ConanProviderId;
  fallbackUsed?: boolean;
}

export type ConanMemoryCategory = 'preference' | 'goal' | 'project' | 'fact' | 'style';

export type ConanMemorySource = 'manual' | 'profile';

export interface ConanMemoryItem {
  id: string;
  userId: string;
  category: ConanMemoryCategory;
  content: string;
  pinned: boolean;
  enabled: boolean;
  source: ConanMemorySource;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ConanMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  model: string;
  attachmentName: string;
  createdAtIso: string;
  sources?: ConanSourceCitation[];
  intelligence?: ConanIntelligenceMeta;
}

export interface ConanAttachment {
  kind: 'image' | 'text' | 'pdf';
  name: string;
  mimeType: string;
  data: string;
  previewUrl?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
}

export type SubjectId = 'maths' | 'science' | 'social-science';

export type OfficialPaidPlanId =
  | 'daily_pass'
  | 'weekly_pass'
  | 'monthly_plus'
  | 'quarterly_pro'
  | 'annual_unlimited';

export type LegacyPaidPlanId = 'plus_monthly' | 'plus_quarterly' | 'pro_yearly';

export type AnyPaidPlanId = OfficialPaidPlanId | LegacyPaidPlanId;

export type PlanTierId = 'free' | 'trial' | AnyPaidPlanId;

export interface VideoAllowanceSnapshot {
  authenticated: boolean;
  planId: PlanTierId;
  planName: string;
  isPaidPlan: boolean;
  isUnlimited: boolean;
  displayMode: 'lifetime_free' | 'daily_metered' | 'unlimited_fair_use';
  totalLifetimeLimit: number | null;
  usedCount: number;
  remainingCount: number | null;
  highQualityLimit: number | null;
  highQualityUsed: number;
  highQualityRemaining: number | null;
  lowQualityLimit: number | null;
  lowQualityUsed: number;
  lowQualityRemaining: number | null;
  totalSuccessfulGenerations: number;
  hasActiveReservation: boolean;
  activeJobsCount: number;
  maxConcurrentJobs: number;
  priorityRendering: boolean;
  nextResetAtIso: string | null;
  entitlementDayKey?: string;
  fairUseNotice: string;
  completedJobIds: string[];
}

export interface DailyStarRewardStatus {
  istDateKey: string;
  eligible: boolean;
  planId: PlanTierId;
  planName: string;
  rewardAmount: number;
  claimedToday: boolean;
  canClaim: boolean;
  ledgerId: string;
  claimedAtIso: string | null;
  reason: string;
}

export interface EntitlementWindowInfo {
  isActivePaid: boolean;
  entitlementDayIndex: number;
  entitlementDayKey: string;
  windowStartedAtIso: string | null;
  nextResetAtIso: string | null;
  remainingMs: number;
  remainingHours: number;
  remainingDays: number;
}

export interface ConanPlanOption {
  id: PlanTierId;
  name: string;
  shortName: string;
  badge: string;
  billingLabel: string;
  pricePaise?: number;
  priceInr: number;
  durationHours?: number | null;
  durationDays: number | null;
  durationLabel?: string;
  highQualityVideosPerDay?: number | null;
  lowQualityVideosPerDay?: number | null;
  lifetimeFreeVideos?: number;
  isVideoUnlimited?: boolean;
  dailyStars?: number;
  priorityRendering?: boolean;
  premiumAiAccess?: boolean;
  premiumExplainerAccess?: boolean;
  recommended?: boolean;
  isLegacy?: boolean;
  videoSummaryLabel?: string;
  dailyTurnLimit: number;
  dailyCoreTurnLimit: number;
  periodTurnLimit: number | null;
  maxContextTurns: number;
  maxHistoryTokenBudget: number;
  attachmentsAllowed: boolean;
  visualNotesImageAllowed?: boolean;
  priorityRouting: boolean;
  isPaidPlan: boolean;
  highlights: string[];
  fairUseNotice: string;
}

export type VisualNotesStyle = 'notebook' | 'midnight' | 'cheatsheet' | 'mindmap';
export type VisualNotesLanguage = 'english' | 'hinglish' | 'hindi';

export interface VisualNotesConceptCard {
  heading: string;
  highlight: string;
  points: string[];
}

export interface VisualNotesFormulaItem {
  label: string;
  expression: string;
  unitOrNote: string;
}

export interface VisualNotesFlowStep {
  step: string;
  detail: string;
}

export interface VisualNotesSheet {
  title: string;
  subtitle: string;
  subject: string;
  classLabel: string;
  boardLabel: string;
  coreDefinition: string;
  keyConcepts: VisualNotesConceptCard[];
  formulas: VisualNotesFormulaItem[];
  flowSteps: VisualNotesFlowStep[];
  examTips: string[];
  memoryTrick: string;
  summaryLine: string;
}

export type UpiAppMethod = 'google_pay_upi' | 'phonepe_upi';

export type CanonicalSubscriptionState =
  | 'FREE'
  | 'TRIAL'
  | 'PRO_ACTIVE'
  | 'PRO_EXPIRED'
  | 'PAYMENT_PENDING'
  | 'CONFIG_ERROR';

export interface ConanBillingConfig {
  currency: 'INR';
  paymentMode: 'upi_qr_direct';
  preferredMethod: UpiAppMethod;
  supportedUpiApps: UpiAppMethod[];
  merchantUpiId: string;
  merchantName: string;
  qrImagePath: string;
  supportEmail: string;
  usdToInrRate: number;
  dailyResetTimezone?: string;
  entitlementSecretConfigured?: boolean;
  razorpayEnabled?: boolean;
  razorpayKeyId?: string;
  plans: ConanPlanOption[];
}

export interface ConanBillingAccount {
  uid: string;
  planId: PlanTierId;
  status: 'active' | 'expired' | 'cancelled';
  trialUsed: boolean;
  trialConsentAccepted: boolean;
  trialStartsAtIso?: string;
  trialExpiresAtIso?: string;
  planStartsAtIso?: string;
  planExpiresAtIso?: string;
  entitlementToken: string;
  dailyTurnsUsed: number;
  dailyResetDate: string;
  periodTurnsUsed: number;
  lastOrderId?: string;
  lastPaymentId?: string;
  updatedAtIso: string;
}

export interface ConanPaymentTransaction {
  id: string;
  userId: string;
  planId: AnyPaidPlanId;
  amountInr: number;
  currency: 'INR';
  gateway: 'google_pay_upi' | 'phonepe_upi' | 'upi_direct' | 'razorpay_upi';
  paymentMethod: string;
  upiReferenceId?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  receiptNumber: string;
  upiVpaMasked?: string;
  status: 'created' | 'pending_verification' | 'verified' | 'failed' | 'refunded';
  createdAtIso: string;
}

export interface PersistentSubscriptionRecord {
  uid: string;
  planId: PlanTierId;
  status: Exclude<CanonicalSubscriptionState, 'CONFIG_ERROR'>;
  startedAtIso?: string;
  expiresAtIso?: string;
  paymentSubmissionId: string;
  planName?: string;
  durationDays?: number;
  amountInr?: number;
  entitlementToken?: string;
  reviewedBy?: string;
  updatedAtIso?: string;
}

export interface PersistentPaymentSubmission {
  submissionId: string;
  uid: string;
  planId: AnyPaidPlanId;
  amount: number;
  utr: string;
  paymentMethod: UpiAppMethod;
  status: 'pending' | 'approved' | 'rejected';
  submittedAtIso: string;
  receiptNumber: string;
  reviewedAtIso?: string;
  reviewedBy?: string;
  rejectionReason?: string;
  email?: string;
  displayName?: string;
  upiVpaMasked?: string;
  planName?: string;
  durationDays?: number;
}

export interface PersistentTrialRecord {
  uid: string;
  status: 'active' | 'expired';
  activatedAtIso?: string;
  expiresAtIso?: string;
}

export interface PersistentUsageRecord {
  uid: string;
  date: string;
  usedTurns: number;
  updatedAtIso?: string;
  planId?: PlanTierId;
}

export interface AdminAuditLogRecord {
  id: string;
  adminUid: string;
  adminEmail: string;
  action: 'approve_payment' | 'reject_payment' | 'manual_extend' | 'config_update';
  submissionId: string;
  targetUid: string;
  planId: PlanTierId;
  utr: string;
  reason: string;
  createdAtIso: string;
}

export interface ConanAiUsageLog {
  id: string;
  userId: string;
  requestId: string;
  modelUsed: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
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
  planId: PlanTierId;
  createdAtIso: string;
}

export type SubscriptionBadgeTier = 'silver' | 'gold' | 'platinum';

export type LeaderboardClassLevel =
  | 'Class 6'
  | 'Class 7'
  | 'Class 8'
  | 'Class 9'
  | 'Class 10'
  | 'Class 11'
  | 'Class 12';

export interface IstWeekInfo {
  weekKey: string;
  weekLabel: string;
  timezone: 'Asia/Kolkata';
  resetScheduleLabel: string;
  weekStartUtcIso: string;
  nextResetUtcIso: string;
  msUntilReset: number;
}

export interface ConanQuizHistoryItem {
  id: string;
  subject: string;
  score: number;
  totalQuestions: number;
  starsEarned: number;
  completedAtIso: string;
}

export interface ConanReferralHistoryItem {
  id: string;
  referredLabel: string;
  starsEarned: number;
  createdAtIso: string;
}

export interface ConanStudentHubAccount {
  uid: string;
  photoUrl: string;
  lifetimeStars: number;
  weeklyStars: number;
  currentWeekKey: string;
  badgeTier: SubscriptionBadgeTier;
  badgeSignature: string;
  nameChangeCount: number;
  avatarChangeCount: number;
  customizationStateToken: string;
  referralCode: string;
  quizHistoryCount: number;
  recentQuizzes: ConanQuizHistoryItem[];
  referralHistoryCount: number;
  recentReferrals: ConanReferralHistoryItem[];
  updatedAtIso: string;
}

export interface ConanWeeklyLeaderboardEntry {
  id: string;
  uid: string;
  weekKey: string;
  classLevel: LeaderboardClassLevel;
  displayName: string;
  photoUrl: string;
  badgeTier: SubscriptionBadgeTier;
  badgeSignature: string;
  weeklyStars: number;
  updatedAtIso: string;
}

export interface PublicWeeklyLeaderboardRow {
  rank: number;
  uid: string;
  displayName: string;
  photoUrl: string;
  classLevel: LeaderboardClassLevel;
  weekKey: string;
  badgeTier: SubscriptionBadgeTier;
  weeklyStars: number;
  isCurrentUser: boolean;
}

export type ProfileCustomizationField = 'name' | 'avatar';

export interface ConanProfileOrder {
  id: string;
  userId: string;
  idempotencyKey: string;
  targetField: ProfileCustomizationField;
  previousValue: string;
  newValue: string;
  amountInr: 5;
  currency: 'INR';
  orderRef: string;
  upiApp: 'google_pay_upi' | 'phonepe_upi' | 'razorpay_upi';
  upiReferenceId: string;
  receiptNumber: string;
  status: 'created' | 'pending_verification' | 'verified' | 'failed' | 'cancelled';
  consumed: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ConanProfileChangeLog {
  id: string;
  userId: string;
  targetField: ProfileCustomizationField;
  previousValue: string;
  newValue: string;
  amountInr: 0 | 5;
  paymentStatus: 'free_first_change' | 'verified_paid';
  orderId: string;
  receiptNumber: string;
  upiReferenceId: string;
  createdAtIso: string;
}
