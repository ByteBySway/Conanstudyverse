import type { CaptureSourceKind, ScreenAnnotation } from '../multimodal/types';

export type NeuroPlatformId = 'web' | 'android' | 'windows' | 'macos';

export interface PlatformCapabilityReport {
  platform: NeuroPlatformId;
  screenCaptureMethod: string;
  overlayMethod: string;
  nativeReady: boolean;
}

/**
 * Shared cross-platform adapter contracts so CONAN NEURO's intelligence,
 * planner, decision engine, and WebSocket protocol can be reused unchanged
 * across Phase 1 (Web), Phase 2 (Android), Phase 3 (Windows), and Phase 4 (macOS).
 */
export interface ScreenCaptureAdapter {
  readonly platform: NeuroPlatformId;
  isSupported(): boolean;
  startCapture(source: CaptureSourceKind): Promise<void>;
  pauseCapture(): void;
  resumeCapture(): void;
  stopCapture(): void;
}

export interface OverlayAdapter {
  readonly platform: NeuroPlatformId;
  supportsSystemWideOverlay: boolean;
  renderAnnotations(annotations: ScreenAnnotation[]): void;
  clearAnnotations(): void;
  dispose(): void;
}

export const PLATFORM_ROADMAP: PlatformCapabilityReport[] = [
  {
    platform: 'web',
    screenCaptureMethod: 'Browser getDisplayMedia + Mobile rear camera fallback',
    overlayMethod: 'SVG video preview overlay + Document Picture-in-Picture controls',
    nativeReady: true,
  },
  {
    platform: 'android',
    screenCaptureMethod: 'Planned: MediaProjection API with foreground consent service',
    overlayMethod: 'Planned: Android in-app canvas / SYSTEM_ALERT_WINDOW opt-in overlay',
    nativeReady: false,
  },
  {
    platform: 'windows',
    screenCaptureMethod: 'Planned: Windows Graphics Capture API',
    overlayMethod: 'Planned: Click-through DirectComposition transparent overlay window',
    nativeReady: false,
  },
  {
    platform: 'macos',
    screenCaptureMethod: 'Planned: ScreenCaptureKit (inspired by Freefall architecture)',
    overlayMethod: 'Planned: Floating AppKit transparent overlay panel + AX privacy masking',
    nativeReady: false,
  },
];
