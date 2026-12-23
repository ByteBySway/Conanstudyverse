import type { LiveDiagramPayload, NeuroAgentState, ScreenAnnotation } from '../multimodal/types';
import type { NeuroPlatformId } from './platformAdapters';

export interface NotchPositionOffset {
  x: number;
  y: number;
}

export interface NotchSnapshotPayload {
  agentState: NeuroAgentState;
  statusText: string;
  micLevel: number;
  expanded: boolean;
  position: NotchPositionOffset;
  connected: boolean;
  muted: boolean;
  paused: boolean;
}

/**
 * Shared modular host contract for the floating CONAN NEURO notch.
 * - Today (Web): Rendered inside the CONAN NEURO browser window (WebInWindowNotchAdapter).
 * - Future (Windows Native): A native Electron/Tauri/WinUI3 shell implements this exact
 *   interface with HWND_TOPMOST + WS_EX_TRANSPARENT / DirectComposition so the same
 *   CONAN notch floats always-on-top across unrelated desktop applications.
 */
export interface NotchOverlayHostAdapter {
  readonly platform: NeuroPlatformId;
  readonly isSystemWideAlwaysOnTop: boolean;
  readonly supportsClickThrough: boolean;
  syncState(payload: NotchSnapshotPayload): void;
  setExpanded(expanded: boolean): void;
  setPosition(offset: NotchPositionOffset): void;
  renderAnnotations(annotations: ScreenAnnotation[]): void;
  showDiagram(diagram: LiveDiagramPayload | null): void;
  clearVisuals(): void;
  dispose(): void;
}

/**
 * Web implementation honestly scoped to the CONAN NEURO browser tab/window.
 */
export class WebInWindowNotchAdapter implements NotchOverlayHostAdapter {
  readonly platform: NeuroPlatformId = 'web';
  readonly isSystemWideAlwaysOnTop = false;
  readonly supportsClickThrough = false;

  private lastState: NotchSnapshotPayload | null = null;
  private onExpand?: (expanded: boolean) => void;
  private onPosition?: (pos: NotchPositionOffset) => void;
  private onAnnotations?: (annotations: ScreenAnnotation[]) => void;
  private onDiagram?: (diagram: LiveDiagramPayload | null) => void;

  constructor(hooks?: {
    onExpand?: (expanded: boolean) => void;
    onPosition?: (pos: NotchPositionOffset) => void;
    onAnnotations?: (annotations: ScreenAnnotation[]) => void;
    onDiagram?: (diagram: LiveDiagramPayload | null) => void;
  }) {
    this.onExpand = hooks?.onExpand;
    this.onPosition = hooks?.onPosition;
    this.onAnnotations = hooks?.onAnnotations;
    this.onDiagram = hooks?.onDiagram;
  }

  getLastState(): NotchSnapshotPayload | null {
    return this.lastState;
  }

  syncState(payload: NotchSnapshotPayload): void {
    this.lastState = payload;
  }

  setExpanded(expanded: boolean): void {
    this.onExpand?.(expanded);
  }

  setPosition(offset: NotchPositionOffset): void {
    this.onPosition?.(offset);
  }

  renderAnnotations(annotations: ScreenAnnotation[]): void {
    this.onAnnotations?.(annotations);
  }

  showDiagram(diagram: LiveDiagramPayload | null): void {
    this.onDiagram?.(diagram);
  }

  clearVisuals(): void {
    this.onAnnotations?.([]);
    this.onDiagram?.(null);
  }

  dispose(): void {
    this.lastState = null;
  }
}

/**
 * Documented IPC bridge specification reserved for the future Windows native companion app.
 * No system-wide control is claimed or simulated in the web browser runtime.
 */
export const WINDOWS_OVERLAY_IPC_CHANNELS = {
  syncState: 'conan-notch:sync-state',
  setPosition: 'conan-notch:set-position',
  setExpanded: 'conan-notch:set-expanded',
  renderAnnotations: 'conan-notch:render-annotations',
  showDiagram: 'conan-notch:show-diagram',
  clearVisuals: 'conan-notch:clear-visuals',
  invokeCommand: 'conan-notch:invoke-command',
} as const;
