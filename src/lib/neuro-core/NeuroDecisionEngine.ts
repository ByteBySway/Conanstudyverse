/**
 * Inspired by Freefall's dual-core architecture (MIT Reference: walidboulanouar/freefall),
 * NeuroDecisionEngine executes fast, zero-latency local micro-decisions BEFORE invoking
 * heavy planning or external model calls.
 */

export type NeuroIntentKind =
  | 'visual_explain'
  | 'screen_question'
  | 'annotate_region'
  | 'interrupt_steer'
  | 'sensitive_action'
  | 'casual_chat';

export interface NeuroDecision {
  intent: NeuroIntentKind;
  requiresHeavyPlanner: boolean;
  requiresConfirmation: boolean;
  suggestedVisualKind?: 'diagram' | 'flowchart' | 'mindmap' | 'graph' | 'equation' | 'table' | 'timeline';
  shouldClearOldAnnotations: boolean;
  shouldForceScreenCapture: boolean;
  confidence: number;
  reason: string;
}

export interface ScreenTransitionAssessment {
  changed: boolean;
  majorTabOrWindowSwitch: boolean;
  diffScore: number;
  label: string;
}

const SENSITIVE_ACTION_REGEX =
  /\b(delete|remove all|rm -rf|drop table|format|wipe|transfer money|pay now|send email|submit form|publish|deploy|password|otp|credit card|api key)\b/i;

const INTERRUPT_STEER_REGEX =
  /\b(wait|stop|hold on|ruk|ruko|no not that|instead|skip|change topic|galat|nahi|dusra|focus on)\b/i;

const VISUAL_EXPLAIN_REGEX =
  /\b(explain|teach|samjhao|samjha|how does|kaise|diagram|flowchart|mind ?map|graph|chart|timeline|equation|derive|photosynthesis|mitosis|circuit|cycle|process|step by step|steps|compare|table)\b/i;

const ANNOTATE_REGEX =
  /\b(point|highlight|circle|arrow|box|mark|show me where|kahan|kidhar|which button|error line|this part)\b/i;

const SCREEN_QUESTION_REGEX =
  /\b(screen|this page|here|visible|read this|what is this|yeh kya|ye kya|code|bug|error|diagram on|image|pdf|slide|video)\b/i;

const VISUAL_KIND_MAP: Array<{ re: RegExp; kind: NonNullable<NeuroDecision['suggestedVisualKind']> }> = [
  { re: /\b(mind ?map|branches|overview)\b/i, kind: 'mindmap' },
  { re: /\b(flowchart|workflow|pipeline|algorithm|steps?)\b/i, kind: 'flowchart' },
  { re: /\b(timeline|history|chronolog|era|evolution)\b/i, kind: 'timeline' },
  { re: /\b(graph|chart|plot|curve|trend|rate)\b/i, kind: 'graph' },
  { re: /\b(equation|formula|derive|integral|quadratic|latex|math)\b/i, kind: 'equation' },
  { re: /\b(table|compare|difference|vs\.?)\b/i, kind: 'table' },
];

export class NeuroDecisionEngine {
  private readonly majorDiffThreshold: number;
  private readonly minorDiffThreshold: number;

  constructor(options?: { minorDiffThreshold?: number; majorDiffThreshold?: number }) {
    this.minorDiffThreshold = options?.minorDiffThreshold ?? 0.025;
    this.majorDiffThreshold = options?.majorDiffThreshold ?? 0.28;
  }

  classifyUtterance(text: string, hasActiveScreen: boolean, isAiSpeaking: boolean): NeuroDecision {
    const clean = text.trim();
    if (!clean) {
      return {
        intent: 'casual_chat',
        requiresHeavyPlanner: false,
        requiresConfirmation: false,
        shouldClearOldAnnotations: false,
        shouldForceScreenCapture: false,
        confidence: 0.4,
        reason: 'Empty input',
      };
    }

    if (SENSITIVE_ACTION_REGEX.test(clean)) {
      return {
        intent: 'sensitive_action',
        requiresHeavyPlanner: false,
        requiresConfirmation: true,
        shouldClearOldAnnotations: false,
        shouldForceScreenCapture: hasActiveScreen,
        confidence: 0.94,
        reason: 'Matches consequential or sensitive action pattern; user confirmation required.',
      };
    }

    if (isAiSpeaking && INTERRUPT_STEER_REGEX.test(clean)) {
      return {
        intent: 'interrupt_steer',
        requiresHeavyPlanner: false,
        requiresConfirmation: false,
        shouldClearOldAnnotations: true,
        shouldForceScreenCapture: hasActiveScreen,
        confidence: 0.9,
        reason: 'User interrupted active speech with a steering command.',
      };
    }

    const matchedVisualKind = VISUAL_KIND_MAP.find((m) => m.re.test(clean))?.kind;

    if (ANNOTATE_REGEX.test(clean) && hasActiveScreen) {
      return {
        intent: 'annotate_region',
        requiresHeavyPlanner: false,
        requiresConfirmation: false,
        shouldClearOldAnnotations: true,
        shouldForceScreenCapture: true,
        confidence: 0.87,
        reason: 'User requested a live pointer or highlight on the shared screen.',
      };
    }

    if (VISUAL_EXPLAIN_REGEX.test(clean)) {
      return {
        intent: 'visual_explain',
        requiresHeavyPlanner: true,
        requiresConfirmation: false,
        suggestedVisualKind: matchedVisualKind ?? 'diagram',
        shouldClearOldAnnotations: true,
        shouldForceScreenCapture: hasActiveScreen,
        confidence: 0.86,
        reason: 'Topic benefits from structured step-by-step visual explanation.',
      };
    }

    if (hasActiveScreen && SCREEN_QUESTION_REGEX.test(clean)) {
      return {
        intent: 'screen_question',
        requiresHeavyPlanner: false,
        requiresConfirmation: false,
        shouldClearOldAnnotations: false,
        shouldForceScreenCapture: true,
        confidence: 0.82,
        reason: 'Question references current visible screen content.',
      };
    }

    return {
      intent: hasActiveScreen ? 'screen_question' : 'casual_chat',
      requiresHeavyPlanner: false,
      requiresConfirmation: false,
      shouldClearOldAnnotations: false,
      shouldForceScreenCapture: hasActiveScreen,
      confidence: 0.65,
      reason: hasActiveScreen ? 'Default screen-grounded turn.' : 'Standard conversational turn.',
    };
  }

  assessScreenTransition(diffScore: number): ScreenTransitionAssessment {
    const safeDiff = Number.isFinite(diffScore) ? Math.max(0, Math.min(1, diffScore)) : 0;
    if (safeDiff >= this.majorDiffThreshold) {
      return {
        changed: true,
        majorTabOrWindowSwitch: true,
        diffScore: safeDiff,
        label: 'Major screen or tab switch detected',
      };
    }
    if (safeDiff >= this.minorDiffThreshold) {
      return {
        changed: true,
        majorTabOrWindowSwitch: false,
        diffScore: safeDiff,
        label: 'Screen content updated',
      };
    }
    return {
      changed: false,
      majorTabOrWindowSwitch: false,
      diffScore: safeDiff,
      label: 'Screen unchanged (skipped upload)',
    };
  }
}
