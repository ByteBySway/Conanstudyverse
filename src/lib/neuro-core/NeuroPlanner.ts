import type { LiveDiagramPayload, ScreenAnnotation } from '../multimodal/types';
import type { NeuroDecision } from './NeuroDecisionEngine';

export interface PlannedExplanationStep {
  stepNumber: number;
  title: string;
  voiceDirective: string;
  annotation?: Pick<
    ScreenAnnotation,
    'type' | 'x' | 'y' | 'w' | 'h' | 'x2' | 'y2' | 'label' | 'color' | 'stepNumber'
  >;
}

export interface NeuroActionPlan {
  id: string;
  goal: string;
  visualKind: NonNullable<NeuroDecision['suggestedVisualKind']> | 'concept';
  requiresConfirmation: boolean;
  steps: PlannedExplanationStep[];
  promptInstruction: string;
  createdAt: number;
}

/**
 * NeuroPlanner translates high-level learning/explanation requests into
 * structured, synchronized visual-and-voice execution plans.
 * Works alongside Gemini Live tool calling to ensure step markers, highlights,
 * diagrams, and spoken explanations follow a coherent sequence.
 */
export class NeuroPlanner {
  buildPlan(goal: string, decision: NeuroDecision, hasScreen: boolean): NeuroActionPlan {
    const cleanGoal = goal.trim().slice(0, 320);
    const visualKind = decision.suggestedVisualKind ?? (hasScreen ? 'diagram' : 'flowchart');

    if (decision.requiresConfirmation) {
      return {
        id: `plan-${Date.now()}`,
        goal: cleanGoal,
        visualKind: 'concept',
        requiresConfirmation: true,
        steps: [
          {
            stepNumber: 1,
            title: 'Request User Approval',
            voiceDirective: 'Pause and ask the user for explicit confirmation before proceeding.',
          },
        ],
        promptInstruction:
          'This request involves a potentially sensitive or consequential action. Call request_action_confirmation first and wait for explicit approval.',
        createdAt: Date.now(),
      };
    }

    if (decision.intent === 'visual_explain') {
      const steps: PlannedExplanationStep[] = [
        {
          stepNumber: 1,
          title: 'Anchor the Core Idea',
          voiceDirective: 'State the intuition clearly in one sentence while placing step marker 1.',
          annotation: hasScreen
            ? {
                type: 'step_marker',
                x: 0.22,
                y: 0.28,
                label: '1. Core Idea',
                color: 'blue',
                stepNumber: 1,
              }
            : undefined,
        },
        {
          stepNumber: 2,
          title: 'Walk Through the Process',
          voiceDirective: 'Call show_visual_diagram with ordered steps and highlight each part as spoken.',
          annotation: hasScreen
            ? {
                type: 'step_marker',
                x: 0.5,
                y: 0.5,
                label: '2. Mechanism',
                color: 'violet',
                stepNumber: 2,
              }
            : undefined,
        },
        {
          stepNumber: 3,
          title: 'Summarize & Check Understanding',
          voiceDirective: 'Give a crisp takeaway and ask one short check question.',
          annotation: hasScreen
            ? {
                type: 'step_marker',
                x: 0.76,
                y: 0.68,
                label: '3. Key Takeaway',
                color: 'emerald',
                stepNumber: 3,
              }
            : undefined,
        },
      ];

      return {
        id: `plan-${Date.now()}`,
        goal: cleanGoal,
        visualKind,
        requiresConfirmation: false,
        steps,
        promptInstruction: [
          `[NEURO PLAN — ${visualKind.toUpperCase()}]`,
          'Deliver this explanation in synchronized numbered steps:',
          '1) Use clear_annotations if switching topics.',
          hasScreen
            ? '2) Call draw_annotation with type="step_marker" (stepNumber 1, 2, 3...) or arrow/highlight on the relevant visible regions as you explain each step.'
            : '2) Keep spoken explanation crisp and visual.',
          `3) Call show_visual_diagram with kind="${visualKind === 'mindmap' || visualKind === 'table' || visualKind === 'timeline' ? 'flowchart' : visualKind}" (or equation/graph/concept) so the student has a structured diagram to replay later.`,
          '4) Speak each step in order and wait briefly if interrupted.',
        ].join(' '),
        createdAt: Date.now(),
      };
    }

    return {
      id: `plan-${Date.now()}`,
      goal: cleanGoal,
      visualKind: 'concept',
      requiresConfirmation: false,
      steps: [
        {
          stepNumber: 1,
          title: hasScreen ? 'Inspect Current Screen' : 'Direct Response',
          voiceDirective: 'Respond concisely and point to visible elements if relevant.',
        },
      ],
      promptInstruction: hasScreen
        ? 'Answer grounded in the latest visible screen frame and call draw_annotation when pointing to specific elements.'
        : 'Respond concisely in natural spoken rhythm.',
      createdAt: Date.now(),
    };
  }

  /**
   * Builds a lightweight diagram summary payload from completed step plans
   * when replaying or persisting structured visual metadata.
   */
  planToDiagramFallback(plan: NeuroActionPlan): LiveDiagramPayload {
    return {
      id: `diag-${plan.id}`,
      kind: 'flowchart',
      title: plan.goal.slice(0, 64) || 'Visual Explanation Plan',
      summary: 'Structured sequence generated by CONAN NEURO Planner.',
      items: plan.steps.map((s) => s.title),
      createdAt: plan.createdAt,
      epoch: 0,
    };
  }
}
