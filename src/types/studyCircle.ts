export type StudyCircleSection =
  | 'home'
  | 'discover'
  | 'doubts'
  | 'groups'
  | 'library'
  | 'quizzes'
  | 'challenges'
  | 'leaderboard'
  | 'wallet'
  | 'creator-dashboard'
  | 'profile';

export type CircleClassLevel = 'Class 8' | 'Class 9' | 'Class 10' | 'Class 11';
export type CircleGroupClassLevel =
  | CircleClassLevel
  | 'All Classes'
  | 'Class 9 & 10';
export type CircleBoard = 'CBSE' | 'ICSE' | 'State Board' | 'Other';
export type CircleSubject =
  | 'Mathematics'
  | 'Science'
  | 'Social Science'
  | 'English'
  | 'Hindi'
  | 'Other';

export type CircleContributorTier =
  | 'Member'
  | 'Bronze Contributor'
  | 'Silver Contributor'
  | 'Golden Contributor';

export type CircleFeedSort = 'latest' | 'recommended' | 'following' | 'trending';
export type CirclePostKind = 'post' | 'question' | 'tip' | 'summary' | 'quiz_share';
export type CircleResourceType =
  | 'Handwritten Notes (PDF)'
  | 'Chapter-wise Notes'
  | 'Revision Sheets'
  | 'Mind Maps'
  | 'Important Questions'
  | 'Subject Summaries'
  | 'Handwritten Notes'
  | 'PDF'
  | 'Chapter Summary'
  | 'Mind Map'
  | 'PYQ'
  | 'Revision Material';

export const CIRCLE_CLASS_WORLDS: CircleClassLevel[] = [
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
];

export const CIRCLE_BOARDS: CircleBoard[] = ['CBSE', 'ICSE', 'State Board', 'Other'];

export interface CircleProfile {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  classLevel: CircleClassLevel;
  board?: CircleBoard;
  bio: string;
  interests: string[];
  reputationPoints: number;
  questionsSolved: number;
  notesUploaded: number;
  helpfulAnswersCount: number;
  postsCount: number;
  groupsCount: number;
  contributorTier: CircleContributorTier;
  goldenVerified: boolean;
  creatorOfTheWeek?: boolean;
  warningCount?: number;
  lastWarningAtIso?: string;
  accountCreatedIso: string;
}

export interface CircleBookmark {
  id: string;
  targetType: 'post' | 'doubt' | 'library';
  targetId: string;
  title: string;
  subject: string;
  createdAtIso: string;
}

export interface CircleFollowing {
  targetUid: string;
  targetName: string;
  targetUsername: string;
}

export interface CirclePost {
  id: string;
  authorUid: string;
  authorName: string;
  authorUsername: string;
  authorAvatar: string;
  authorClass: CircleClassLevel;
  authorTier: CircleContributorTier;
  authorGolden: boolean;
  kind: CirclePostKind;
  classLevel: CircleClassLevel;
  subject: CircleSubject;
  chapterTopic: string;
  title: string;
  body: string;
  attachmentUrl: string;
  attachmentType: 'image' | 'pdf' | null;
  attachmentName: string;
  likesCount: number;
  commentsCount: number;
  bookmarksCount: number;
  reportCount: number;
  isHidden: boolean;
  sharedQuizId?: string;
  sharedQuizCode?: string;
  sharedQuizTitle?: string;
  sharedQuizQuestionCount?: number;
  createdAtIso: string;
}

export interface CircleComment {
  id: string;
  postId: string;
  parentCommentId: string | null;
  authorUid: string;
  authorName: string;
  authorUsername: string;
  authorTier: CircleContributorTier;
  body: string;
  createdAtIso: string;
}

export interface CircleDoubt {
  id: string;
  authorUid: string;
  authorName: string;
  authorUsername: string;
  authorClass: CircleClassLevel;
  authorTier: CircleContributorTier;
  classLevel: CircleClassLevel;
  subject: CircleSubject;
  chapter: string;
  title: string;
  description: string;
  imageUrl: string;
  isResolved: boolean;
  acceptedAnswerId: string;
  answersCount: number;
  upvotesCount: number;
  reportCount: number;
  isHidden: boolean;
  createdAtIso: string;
}

export interface CircleDoubtAnswer {
  id: string;
  doubtId: string;
  parentAnswerId: string | null;
  authorUid: string;
  authorName: string;
  authorUsername: string;
  authorTier: CircleContributorTier;
  authorGolden: boolean;
  body: string;
  isHelpful: boolean;
  helpfulCount: number;
  createdAtIso: string;
}

export interface CircleGroup {
  id: string;
  name: string;
  description: string;
  classLevel: CircleGroupClassLevel;
  subject: string;
  weeklyTarget: string;
  challengeTitle: string;
  creatorUid: string;
  creatorName: string;
  memberCount: number;
  groupPoints: number;
  createdAtIso: string;
}

export interface CircleGroupMember {
  uid: string;
  groupId: string;
  displayName: string;
  username: string;
  classLevel: CircleClassLevel;
  contributorTier: CircleContributorTier;
  joinedAtIso: string;
}

export interface CircleGroupMessage {
  id: string;
  groupId: string;
  authorUid: string;
  authorName: string;
  authorUsername: string;
  kind: 'discussion' | 'note_share';
  body: string;
  attachmentUrl: string;
  attachmentName: string;
  createdAtIso: string;
}

export interface CircleLibraryItem {
  id: string;
  authorUid: string;
  authorName: string;
  authorUsername: string;
  authorTier: CircleContributorTier;
  authorGolden: boolean;
  title: string;
  description: string;
  resourceType: CircleResourceType;
  classLevel: CircleClassLevel;
  subject: CircleSubject;
  chapter: string;
  fileUrl: string;
  fileType: 'pdf' | 'image';
  fileName: string;
  fileSizeLabel: string;
  likesCount: number;
  downloadsCount: number;
  reportCount: number;
  isHidden: boolean;
  createdAtIso: string;
}

export interface CircleChallengeQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface CircleChallengeConfig {
  id: string;
  title: string;
  category: 'Daily Quiz' | 'Weekly Challenge' | 'Subject Competition';
  classLevel: CircleGroupClassLevel;
  subject: CircleSubject | 'Mixed CBSE';
  durationMinutes: number;
  rewardPoints: number;
  groupBonusPoints: number;
  description: string;
  questions: CircleChallengeQuestion[];
}

export interface CircleChallengeSubmission {
  id: string;
  challengeId: string;
  userId: string;
  groupId: string;
  score: number;
  totalQuestions: number;
  pointsEarned: number;
  completedAtIso: string;
}

export interface CircleReport {
  reportId: string;
  targetType: 'post' | 'doubt' | 'library';
  targetId: string;
  reporterUid: string;
  reason: string;
  status: 'open' | 'reviewed';
  createdAtIso: string;
}

// ============================================================================
// STUDY CIRCLE CREATOR ECONOMY, STARS WALLET, GUILDS & SECURITY TYPES
// ============================================================================

export interface StarsPack {
  id: string;
  inrAmount: number;
  starsAmount: number;
  label: string;
  popular?: boolean;
}

export const STARS_PACKS: StarsPack[] = [
  { id: 'pack-10', inrAmount: 10, starsAmount: 100, label: 'Starter Pack' },
  { id: 'pack-20', inrAmount: 20, starsAmount: 200, label: 'Quick Boost' },
  { id: 'pack-50', inrAmount: 50, starsAmount: 500, label: 'Scholar Pack', popular: true },
  { id: 'pack-100', inrAmount: 100, starsAmount: 1000, label: 'Pro Creator' },
  { id: 'pack-200', inrAmount: 200, starsAmount: 2000, label: 'Guild Leader' },
  { id: 'pack-500', inrAmount: 500, starsAmount: 5000, label: 'Champion Vault' },
];

export const ECONOMY_PRICING = {
  guildNameChangeStars: 20, // 1st selection free
  guildLogoChangeStars: 50,
  guildAnalyticsUnlockStars: 150,
  profileNameChangeStars: 50, // ₹5 equiv (1st free)
  profileAvatarChangeStars: 100, // ₹10 equiv (1st free)
  promoteNote7DaysStars: 50, // ₹5 equiv
  weeklyCreatorRewardInr: 20, // ₹20 per selected top 10 creator
  weeklyCreatorsPerClass: 10,
  defaultGuildMaxMembers: 15,
} as const;

export const DIRECT_UPI_MERCHANT = {
  upiId: 'mallickhimanshusekhar1@okaxis',
  payeeName: 'StudyVerse',
  qrImagePath: '/assets/studyverse-upi-qr.png',
} as const;

export function buildDirectUpiDeepLink(inrAmount: number, orderId: string): string {
  const pa = encodeURIComponent(DIRECT_UPI_MERCHANT.upiId);
  const pn = encodeURIComponent(DIRECT_UPI_MERCHANT.payeeName);
  const am = encodeURIComponent(inrAmount.toFixed(2));
  const tn = encodeURIComponent(`StudyVerse Stars ${orderId}`);
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
}

export type UpiAppChoice = 'direct_qr' | 'gpay' | 'phonepe' | 'upi_intent';
export type PaymentGatewayProvider = 'direct_upi_qr' | 'razorpay' | 'phonepe';

export interface WalletTransaction {
  id: string;
  uid: string;
  kind:
    | 'stars_purchase'
    | 'note_sale_earning'
    | 'note_purchase_spend'
    | 'note_promote_spend'
    | 'guild_rename_spend'
    | 'guild_logo_spend'
    | 'guild_analytics_unlock_spend'
    | 'profile_name_spend'
    | 'profile_avatar_spend'
    | 'weekly_creator_reward_inr'
    | 'payout_debit_inr'
    | 'admin_adjustment'
    | 'refund_reversal';
  currency: 'stars' | 'inr';
  balanceBucket: 'purchasedStars' | 'earnedStars' | 'rewardBalanceInr';
  delta: number;
  description: string;
  referenceId?: string;
  createdAtIso: string;
}

export interface PaymentOrderRecord {
  orderId: string;
  uid: string;
  packId: string;
  inrAmount: number;
  starsAmount: number;
  provider: PaymentGatewayProvider;
  preferredApp: UpiAppChoice;
  status:
    | 'created'
    | 'pending_gateway'
    | 'pending_verification'
    | 'paid_verified'
    | 'failed'
    | 'refunded';
  gatewayOrderId?: string;
  gatewayTxnId?: string;
  submittedUtr?: string;
  submittedAtIso?: string;
  verifiedByAdminEmail?: string;
  rejectionReason?: string;
  createdAtIso: string;
  verifiedAtIso?: string;
}

export interface WalletSummary {
  uid: string;
  purchasedStars: number;
  earnedStars: number;
  totalStars: number;
  rewardBalanceInr: number;
  pendingEarningsInr: number;
  totalWithdrawnInr: number;
  transactions: WalletTransaction[];
  orders: PaymentOrderRecord[];
  gatewayConfigured: {
    directUpiQr: boolean;
    razorpay: boolean;
    phonepe: boolean;
    supportedUpiApps: UpiAppChoice[];
  };
}

export interface StudentEconomyAccount {
  uid: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  classLevel: CircleClassLevel;
  board: CircleBoard;
  ageCategory: 'under_18' | 'adult_18_plus';
  moderationStatus: 'active' | 'warned' | 'suspended' | 'banned';
  moderationReason?: string;
  warningCount: number;
  suspiciousFlagsCount: number;
  nameChangeCount: number;
  avatarChangeCount: number;
  sessionsValidAfterMs: number;
  creatorOfTheWeekCount: number;
  isAdmin: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface GuildMemberRecord {
  uid: string;
  displayName: string;
  username: string;
  classLevel: CircleClassLevel;
  role: 'leader' | 'co_leader' | 'member';
  quizScoreTotal: number;
  quizzesPlayed: number;
  joinedAtIso: string;
}

export interface GuildFeedPost {
  id: string;
  guildId: string;
  authorUid: string;
  authorName: string;
  authorUsername: string;
  role: 'leader' | 'co_leader' | 'member';
  body: string;
  createdAtIso: string;
}

export interface GuildRecord {
  id: string;
  name: string;
  nameChangeCount: number;
  logoUrl: string;
  bannerColor: string;
  description: string;
  classLevel: CircleClassLevel;
  subjectFocus: string;
  leaderUid: string;
  coLeaderUids: string[];
  maxMembers: number;
  members: GuildMemberRecord[];
  analyticsUnlocked: boolean;
  analyticsUnlockedAtIso?: string;
  weeklyQuizPoints: number;
  totalQuizPoints: number;
  matchesWon: number;
  feed: GuildFeedPost[];
  isFrozen: boolean;
  createdAtIso: string;
}

export interface GuildMemberQuizStat {
  uid: string;
  displayName: string;
  username: string;
  role: 'leader' | 'co_leader' | 'member';
  quizzesPlayed: number;
  totalCorrect: number;
  totalIncorrect: number;
  averageScorePercent: number;
  improvementDeltaPercent: number;
  subjectAccuracy: Record<string, number>;
}

export interface GuildAnalyticsReport {
  guildId: string;
  guildName: string;
  classLevel: CircleClassLevel;
  groupAveragePercent: number;
  totalMatchesPlayed: number;
  weeklyProgress: Array<{
    weekLabel: string;
    averagePercent: number;
    submissionsCount: number;
  }>;
  memberStats: GuildMemberQuizStat[];
  recentSubmissions: Array<{
    id: string;
    uid: string;
    displayName: string;
    quizTitle: string;
    subject: string;
    score: number;
    totalQuestions: number;
    percent: number;
    submittedAtIso: string;
  }>;
}

export interface QuizCatalogSummary {
  id: string;
  shareCode?: string;
  title: string;
  classLevel: CircleClassLevel;
  subject: CircleSubject;
  chapter: string;
  durationMinutes: number;
  questionCount: number;
  description: string;
  isCustom?: boolean;
  creatorUid?: string;
  creatorName?: string;
  creatorUsername?: string;
  playsCount?: number;
}

export interface CustomQuizQuestionInput {
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation?: string;
}

export interface CustomQuizCreateInput {
  title: string;
  classLevel: CircleClassLevel;
  subject: CircleSubject;
  chapter: string;
  durationMinutes: number;
  description: string;
  questions: CustomQuizQuestionInput[];
}

export interface QuizChallengerEntry {
  uid: string;
  displayName: string;
  username: string;
  score: number;
  totalQuestions: number;
  percent: number;
  submittedAtIso: string;
}

export interface PublicMiniUser {
  uid: string;
  displayName: string;
  username: string;
}

export interface SocialSafetyState {
  uid: string;
  studyVerseId: string;
  blockedUids: string[];
  blockedUsers: PublicMiniUser[];
  followers: PublicMiniUser[];
  following: PublicMiniUser[];
  followersCount: number;
  followingCount: number;
}

export interface PublicProfileSocialSummary {
  uid: string;
  studyVerseId: string;
  followersCount: number;
  followingCount: number;
  followers: PublicMiniUser[];
  following: PublicMiniUser[];
}

export function formatStudyVerseId(uid: string): string {
  const clean = String(uid || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 8)
    .toUpperCase();
  return `SV-${clean || 'STUDENT1'}`;
}

export interface QuizQuestionPublic {
  id: string;
  prompt: string;
  options: [string, string, string, string];
}

export interface QuizSessionPayload {
  sessionId: string;
  quizId: string;
  title: string;
  classLevel: CircleClassLevel;
  subject: CircleSubject;
  chapter: string;
  durationMinutes: number;
  expiresAtIso: string;
  guildId?: string;
  questions: QuizQuestionPublic[];
}

export interface QuizAnswerFeedback {
  questionId: string;
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
}

export interface QuizSubmissionResult {
  submissionId: string;
  quizId: string;
  score: number;
  totalQuestions: number;
  percent: number;
  reputationEarned: number;
  guildPointsAwarded: number;
  feedback: QuizAnswerFeedback[];
}

export type NoteModerationStatus =
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'flagged_copyright'
  | 'flagged_inappropriate'
  | 'flagged_duplicate'
  | 'flagged_suspicious'
  | 'removed';

export interface NoteMarketplaceItem {
  id: string;
  authorUid: string;
  authorName: string;
  authorUsername: string;
  originalCreatorAttribution?: string;
  originSource?: 'student_upload' | 'legacy_migrated';
  migratedFromId?: string;
  isLegacyArchived?: boolean;
  legacyFileUrl?: string;
  creatorOfTheWeek?: boolean;
  title: string;
  description: string;
  previewText: string;
  resourceType: CircleResourceType;
  classLevel: CircleClassLevel;
  subject: CircleSubject;
  chapter: string;
  pricingType: 'free' | 'premium';
  priceStars: number;
  fileName: string;
  fileType: 'pdf' | 'image';
  fileSizeBytes: number;
  likesCount: number;
  helpfulCount: number;
  viewsCount: number;
  downloadsCount: number;
  purchasesCount: number;
  reportsCount?: number;
  starsEarnedByCreator: number;
  promotedUntilIso: string | null;
  isPromotedNow: boolean;
  moderationStatus: NoteModerationStatus;
  moderationReason?: string;
  viewerUnlocked: boolean;
  viewerLiked: boolean;
  viewerRatedHelpful: boolean;
  createdAtIso: string;
}

export interface WeeklyCreatorScoreBreakdown {
  qualityScore: number; // max 30
  originalityScore: number; // max 25
  genuineLikesScore: number; // max 20
  helpfulRatingsScore: number; // max 15
  accuracyModerationScore: number; // max 10
  totalWeightedScore: number; // max 100
}

export interface WeeklyCreatorEntry {
  rank: number;
  uid: string;
  displayName: string;
  username: string;
  classLevel: CircleClassLevel;
  notesPublishedCount: number;
  genuineLikesCount: number;
  helpfulRatingsCount: number;
  breakdown: WeeklyCreatorScoreBreakdown;
  rewardAmountInr: number;
  rewardStatus: 'pending_review' | 'confirmed' | 'disputed' | 'not_selected';
  creatorOfTheWeek: boolean;
}

export interface WeeklyRewardCycle {
  weekId: string;
  weekLabel: string;
  status: 'open' | 'pending_admin_review' | 'finalized';
  confirmedAtIso?: string;
  confirmedByAdminEmail?: string;
  disputeNote?: string;
  classes: Record<CircleClassLevel, WeeklyCreatorEntry[]>;
}

export interface PayoutRequestRecord {
  id: string;
  uid: string;
  creatorName: string;
  creatorUsername: string;
  amountInr: number;
  method: 'upi' | 'bank_transfer';
  maskedDestination: string;
  isMinor: boolean;
  guardianName?: string;
  guardianRelation?: string;
  guardianConsentConfirmed: boolean;
  status: 'pending_review' | 'approved' | 'paid' | 'rejected' | 'disputed';
  adminNote?: string;
  transactionReference?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface CreatorDashboardStats {
  uid: string;
  classLevel: CircleClassLevel;
  uploadedNotesCount: number;
  totalViews: number;
  totalLikes: number;
  totalHelpfulRatings: number;
  totalPurchases: number;
  earnedStars: number;
  purchasedStars: number;
  approvedRewardsInr: number;
  pendingEarningsInr: number;
  currentWeeklyRank: number | null;
  currentWeeklyScore: number;
  creatorOfTheWeekCount: number;
  notes: NoteMarketplaceItem[];
  payouts: PayoutRequestRecord[];
}

export type ReportCategory = 'copyright' | 'inappropriate' | 'spam' | 'inaccurate' | 'other';

export interface ReportOrAppealRecord {
  id: string;
  type: 'content_report' | 'suspension_appeal' | 'payout_dispute';
  reportCategory?: ReportCategory;
  reporterUid: string;
  reporterName: string;
  targetType: 'post' | 'doubt' | 'note' | 'guild' | 'student' | 'payout';
  targetId: string;
  reason: string;
  status: 'open' | 'resolved_actioned' | 'dismissed';
  adminResolutionNote?: string;
  createdAtIso: string;
  resolvedAtIso?: string;
}

export interface AdminAuditLogEntry {
  id: string;
  adminUid: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  metadata?: Record<string, string | number | boolean>;
  createdAtIso: string;
}

export interface AdminOverviewStats {
  totalStudents: number;
  verifiedStudents: number;
  suspendedStudents: number;
  totalGuilds: number;
  totalMarketplaceNotes: number;
  flaggedNotesCount: number;
  totalQuizSubmissions: number;
  paidStarsOrdersCount: number;
  totalInrPurchased: number;
  pendingPayoutsCount: number;
  openReportsCount: number;
  weeklyRewardPoolInr: number;
  classBreakdown: Record<CircleClassLevel, number>;
}
