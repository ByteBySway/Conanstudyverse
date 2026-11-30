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

export type ConanProfileStoredModelId =
  | 'conan-auto'
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-flash-lite';

export type ConanModelId = ConanProfileStoredModelId;

export interface ConanModelOption {
  id: ConanModelId;
  label: string;
  tagline: string;
}

export interface ConanProfile {
  uid: string;
  displayName: string;
  email: string;
  selectedClass: ConanClassLevel;
  board: ConanBoard;
  themePreference: ConanTheme;
  preferredModel: ConanModelId;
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

export interface ConanMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  model: string;
  attachmentName: string;
  createdAtIso: string;
}

export interface ConanAttachment {
  kind: 'image' | 'text';
  name: string;
  mimeType: string;
  data: string;
  previewUrl?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
}

export type SubjectId = 'maths' | 'science' | 'social-science';

export type PlanTierId =
  | 'free'
  | 'trial'
  | 'plus_monthly'
  | 'plus_quarterly'
  | 'pro_yearly';

export interface ConanPlanOption {
  id: PlanTierId;
  name: string;
  shortName: string;
  badge: string;
  billingLabel: string;
  priceInr: number;
  durationDays: number | null;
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
  planId: 'plus_monthly' | 'plus_quarterly' | 'pro_yearly';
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
