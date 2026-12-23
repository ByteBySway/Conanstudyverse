import type { BoardElement } from '../classroom/types';

export const SUPPORTED_VISUAL_KINDS: ReadonlyArray<BoardElement['kind']> = [
  'concept',
  'diagram',
  'mindmap',
  'flowchart',
  'equation',
  'table',
  'graph',
  'quiz',
  'handwriting',
  'physics',
  'bio_structure',
  'geo_map',
];

export function isSupportedVisualElement(el: unknown): el is BoardElement {
  if (!el || typeof el !== 'object') return false;
  const candidate = el as { id?: unknown; kind?: unknown; title?: unknown };
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    SUPPORTED_VISUAL_KINDS.includes(candidate.kind as BoardElement['kind'])
  );
}

export function getVisualKindLabel(kind: BoardElement['kind']): string {
  switch (kind) {
    case 'diagram':
      return 'Scientific Diagram';
    case 'mindmap':
      return 'Mind Map';
    case 'flowchart':
      return 'Flowchart';
    case 'equation':
      return 'Equation';
    case 'table':
      return 'Comparison Table';
    case 'graph':
      return 'Math Graph';
    case 'quiz':
      return 'Quick Check';
    case 'handwriting':
      return 'Chalkboard Notes';
    case 'physics':
      return 'Physics Simulation';
    case 'bio_structure':
      return 'Biology Illustration';
    case 'geo_map':
      return 'Geography Map';
    default:
      return 'Concept Card';
  }
}

export const VisualRenderingEngine = {
  supportedKinds: SUPPORTED_VISUAL_KINDS,
  isSupportedElement: isSupportedVisualElement,
  getKindLabel: getVisualKindLabel,
} as const;
