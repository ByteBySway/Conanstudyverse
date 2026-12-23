import type {
  BrowserCapabilities,
  CaptureSourceKind,
  ClassifiedPermissionError,
  ConsentDecision,
  MediaPermissionState,
  MediaPermissionTarget,
} from './types';

export interface ConsentAuditEntry {
  action: 'grant' | 'revoke' | 'error' | 'action_approved' | 'action_declined';
  detail: string;
  ts: number;
}

interface PolicyDocument extends Document {
  permissionsPolicy?: { allowsFeature?: (feature: string) => boolean };
  featurePolicy?: { allowsFeature?: (feature: string) => boolean };
}

function checkPolicyAllowed(feature: string): boolean | null {
  if (typeof document === 'undefined') return null;
  const doc = document as PolicyDocument;
  const policy = doc.permissionsPolicy || doc.featurePolicy;
  if (!policy || typeof policy.allowsFeature !== 'function') return null;
  try {
    return Boolean(policy.allowsFeature(feature));
  } catch {
    return null;
  }
}

function detectIsInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function targetLabel(target: MediaPermissionTarget): string {
  if (target === 'screen') return 'Screen sharing';
  if (target === 'camera') return 'Camera';
  return 'Microphone';
}

function createDomLikeError(name: string, message: string): Error {
  const err = new Error(message);
  err.name = name;
  return err;
}

/**
 * Pure helper to classify browser media permission and device errors separately.
 * Never swallows or conflates denied, dismissed, unavailable, in-use, insecure context,
 * policy-blocked, overconstrained, or unsupported errors.
 */
export function classifyMediaError(
  err: unknown,
  target: MediaPermissionTarget,
  options?: { isSecureContext?: boolean; isInIframe?: boolean },
): ClassifiedPermissionError {
  const label = targetLabel(target);
  const secureCtx =
    typeof options?.isSecureContext === 'boolean'
      ? options.isSecureContext
      : typeof window !== 'undefined'
        ? Boolean(window.isSecureContext)
        : true;
  const inIframe =
    typeof options?.isInIframe === 'boolean' ? options.isInIframe : detectIsInIframe();

  const rawName =
    err && typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name || '') : '';
  const rawMessage =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message || '')
      : typeof err === 'string'
        ? err
        : '';
  const lower = rawMessage.toLowerCase();

  // 1. Insecure context (HTTP non-localhost disables mediaDevices in Chrome)
  if (
    !secureCtx ||
    (rawName === 'SecurityError' &&
      (lower.includes('secure') || lower.includes('https') || lower.includes('origin')))
  ) {
    return {
      kind: 'insecure_context',
      permissionState: 'insecure_context',
      target,
      errorName: rawName || 'SecurityError',
      rawMessage,
      userMessage: `${label} requires a secure connection (HTTPS or localhost).`,
      hint: 'Open this app over https:// or http://localhost in Chrome desktop to enable media permissions.',
      retryable: false,
    };
  }

  // 2. Permissions-Policy / iframe allow attribute blocking
  if (
    lower.includes('permissions policy') ||
    lower.includes('permissions-policy') ||
    lower.includes('feature policy') ||
    lower.includes('disallowed by') ||
    lower.includes('not allowed in this document') ||
    (rawName === 'SecurityError' && !lower.includes('secure'))
  ) {
    const policyAttr =
      target === 'screen' ? 'display-capture' : target === 'camera' ? 'camera' : 'microphone';
    return {
      kind: 'policy_blocked',
      permissionState: 'policy_blocked',
      target,
      errorName: rawName || 'SecurityError',
      rawMessage,
      userMessage: `${label} is blocked by this page's Permissions Policy${inIframe ? ' (embedded preview iframe)' : ''}.`,
      hint: inIframe
        ? `Open this app directly in its own Chrome desktop tab, or grant allow="${policyAttr}" on the embedding iframe.`
        : `Ensure the server sends Permissions-Policy: ${policyAttr}=(self).`,
      retryable: false,
    };
  }

  // 3. NotAllowedError / PermissionDeniedError — carefully distinguish OS-denied, dismissed, and browser-blocked
  if (rawName === 'NotAllowedError' || rawName === 'PermissionDeniedError') {
    if (lower.includes('by system') || lower.includes('system denied') || lower.includes('system permission')) {
      return {
        kind: 'system_denied',
        permissionState: 'denied',
        target,
        errorName: rawName,
        rawMessage,
        userMessage: `${label} is blocked by your operating system privacy settings.`,
        hint:
          target === 'screen'
            ? 'Enable Screen Recording for Chrome in macOS System Settings (Privacy & Security) or Windows Privacy settings, then restart Chrome.'
            : `Enable ${label} access for Chrome in your OS Privacy & Security settings, then click Retry Permission.`,
        retryable: true,
      };
    }

    if (
      lower.includes('dismiss') ||
      lower.includes('cancel') ||
      lower.includes('closed') ||
      lower.includes('aborted by user')
    ) {
      return {
        kind: 'dismissed',
        permissionState: 'dismissed',
        target,
        errorName: rawName,
        rawMessage,
        userMessage: `${label} prompt was dismissed before granting access.`,
        hint: 'Click Retry Permission whenever you are ready and choose Allow in the Chrome prompt.',
        retryable: true,
      };
    }

    return {
      kind: 'denied',
      permissionState: 'denied',
      target,
      errorName: rawName,
      rawMessage,
      userMessage: `${label} permission was denied by the browser.`,
      hint:
        target === 'screen'
          ? 'If you cancelled the share picker, click Retry Permission. If Chrome blocked it, check the site controls icon in the address bar.'
          : `Click the site controls/lock icon in Chrome's address bar, set ${label} to "Allow", then click Retry Permission.`,
      retryable: true,
    };
  }

  // 4. AbortError — picker closed or interrupted
  if (rawName === 'AbortError') {
    return {
      kind: 'dismissed',
      permissionState: 'dismissed',
      target,
      errorName: rawName,
      rawMessage,
      userMessage: `${label} request was cancelled before it could start.`,
      hint: 'Click Retry Permission to open the browser prompt again.',
      retryable: true,
    };
  }

  // 5. Device unavailable / not found
  if (rawName === 'NotFoundError' || rawName === 'DevicesNotFoundError') {
    return {
      kind: 'unavailable',
      permissionState: 'unavailable',
      target,
      errorName: rawName,
      rawMessage,
      userMessage:
        target === 'screen'
          ? 'No sharable screen, window, or browser tab was found.'
          : `No ${target} device was detected on this computer.`,
      hint:
        target === 'screen'
          ? 'Make sure a display/window is available and try again.'
          : `Connect or enable your ${target} in system sound/camera settings, then click Retry Permission.`,
      retryable: true,
    };
  }

  // 6. Hardware busy / already in use
  if (rawName === 'NotReadableError' || rawName === 'TrackStartError') {
    return {
      kind: 'in_use',
      permissionState: 'in_use',
      target,
      errorName: rawName,
      rawMessage,
      userMessage:
        target === 'screen'
          ? 'Could not read your screen stream. Another app or OS restriction may be blocking capture.'
          : `${label} is already in use by another app or failed to start.`,
      hint:
        target === 'screen'
          ? 'Close conflicting screen recorders or check OS Screen Recording permissions, then click Retry Permission.'
          : `Close other apps/tabs using your ${target} (Meet, Zoom, OBS, etc.) and click Retry Permission.`,
      retryable: true,
    };
  }

  // 7. Overconstrained constraints
  if (rawName === 'OverconstrainedError' || rawName === 'ConstraintNotSatisfiedError') {
    return {
      kind: 'overconstrained',
      permissionState: 'error',
      target,
      errorName: rawName,
      rawMessage,
      userMessage: `${label} does not support the requested capture settings.`,
      hint: 'Try clicking Retry Permission or select a different device in Chrome site settings.',
      retryable: true,
    };
  }

  // 8. Missing user activation / unfocused document
  if (rawName === 'InvalidStateError') {
    return {
      kind: 'invalid_state',
      permissionState: 'error',
      target,
      errorName: rawName,
      rawMessage,
      userMessage: `${label} must be started directly from a button click in the active tab.`,
      hint: 'Keep this Chrome tab focused and click Retry Permission directly.',
      retryable: true,
    };
  }

  // 9. Missing API / unsupported browser
  if (rawName === 'NotSupportedError' || rawName === 'TypeError') {
    return {
      kind: 'unsupported',
      permissionState: 'unsupported',
      target,
      errorName: rawName,
      rawMessage,
      userMessage:
        target === 'screen'
          ? 'Desktop screen sharing is not supported in this browser.'
          : `${label} capture is not supported in this browser.`,
      hint:
        target === 'screen'
          ? 'Use Chrome or Edge on desktop for screen sharing, or switch to Live Camera.'
          : 'Use the latest version of Chrome, Edge, or Firefox.',
      retryable: false,
    };
  }

  // 10. Unknown / generic browser error
  return {
    kind: 'error',
    permissionState: 'error',
    target,
    errorName: rawName || 'Error',
    rawMessage,
    userMessage: rawMessage || `Unable to access ${label.toLowerCase()}.`,
    hint: 'Check Chrome console details and click Retry Permission.',
    retryable: true,
  };
}

/**
 * PermissionManager enforces explicit user consent before screen/camera/mic capture,
 * checks secure context & Permissions Policy, queries passive browser permission status
 * without triggering prompts, classifies every error distinctly, and maintains an audit log.
 */
export class PermissionManager {
  private currentConsent: ConsentDecision | null = null;
  private auditLog: ConsentAuditEntry[] = [];

  detectCapabilities(): BrowserCapabilities {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return {
        supportsDisplayCapture: false,
        supportsCamera: false,
        supportsMicrophone: false,
        supportsDocumentPiP: false,
        supportsWebSocket: false,
        isMobileLike: false,
        isSecureContext: false,
        isInIframe: false,
        protocol: '',
        displayCapturePolicyAllowed: null,
        micPolicyAllowed: null,
        cameraPolicyAllowed: null,
      };
    }

    const media = navigator.mediaDevices;
    const ua = navigator.userAgent || '';
    const isMobileLike = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    const isSecureContext = Boolean(window.isSecureContext);
    const isInIframe = detectIsInIframe();

    return {
      supportsDisplayCapture: Boolean(
        isSecureContext && media && typeof media.getDisplayMedia === 'function',
      ),
      supportsCamera: Boolean(isSecureContext && media && typeof media.getUserMedia === 'function'),
      supportsMicrophone: Boolean(
        isSecureContext && media && typeof media.getUserMedia === 'function',
      ),
      supportsDocumentPiP: Boolean(
        'documentPictureInPicture' in window &&
          typeof (window as unknown as { documentPictureInPicture?: { requestWindow?: unknown } })
            .documentPictureInPicture?.requestWindow === 'function',
      ),
      supportsWebSocket: typeof WebSocket === 'function',
      isMobileLike,
      isSecureContext,
      isInIframe,
      protocol: window.location?.protocol || '',
      displayCapturePolicyAllowed: checkPolicyAllowed('display-capture'),
      micPolicyAllowed: checkPolicyAllowed('microphone'),
      cameraPolicyAllowed: checkPolicyAllowed('camera'),
    };
  }

  /**
   * Passive pre-flight check before attempting a user-initiated media capture call.
   * Returns a classified error if the browser context cannot possibly grant the request,
   * or null if it is safe to call getDisplayMedia()/getUserMedia().
   */
  assertCanRequestCapture(target: MediaPermissionTarget): ClassifiedPermissionError | null {
    const caps = this.detectCapabilities();

    if (!caps.isSecureContext) {
      return classifyMediaError(
        createDomLikeError(
          'SecurityError',
          `${targetLabel(target)} requires HTTPS or localhost (current protocol: ${caps.protocol || 'unknown'}).`,
        ),
        target,
        { isSecureContext: false, isInIframe: caps.isInIframe },
      );
    }

    const policyAllowed =
      target === 'screen'
        ? caps.displayCapturePolicyAllowed
        : target === 'camera'
          ? caps.cameraPolicyAllowed
          : caps.micPolicyAllowed;

    if (policyAllowed === false) {
      const feature =
        target === 'screen' ? 'display-capture' : target === 'camera' ? 'camera' : 'microphone';
      return classifyMediaError(
        createDomLikeError(
          'SecurityError',
          `Access to ${feature} is disallowed by permissions policy.`,
        ),
        target,
        { isSecureContext: caps.isSecureContext, isInIframe: caps.isInIframe },
      );
    }

    const supported =
      target === 'screen'
        ? caps.supportsDisplayCapture
        : target === 'camera'
          ? caps.supportsCamera
          : caps.supportsMicrophone;

    if (!supported) {
      return classifyMediaError(
        createDomLikeError(
          'NotSupportedError',
          target === 'screen'
            ? 'navigator.mediaDevices.getDisplayMedia is not available in this browser.'
            : 'navigator.mediaDevices.getUserMedia is not available in this browser.',
        ),
        target,
        { isSecureContext: caps.isSecureContext, isInIframe: caps.isInIframe },
      );
    }

    return null;
  }

  /**
   * Passively checks microphone (or camera) permission state via the Permissions API
   * WITHOUT triggering any browser permission prompt.
   */
  async queryPermissionState(target: 'microphone' | 'camera'): Promise<MediaPermissionState> {
    const caps = this.detectCapabilities();
    if (!caps.isSecureContext) return 'insecure_context';
    if (
      (target === 'microphone' && caps.micPolicyAllowed === false) ||
      (target === 'camera' && caps.cameraPolicyAllowed === false)
    ) {
      return 'policy_blocked';
    }
    const supported = target === 'microphone' ? caps.supportsMicrophone : caps.supportsCamera;
    if (!supported) return 'unsupported';
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
      return 'idle';
    }
    try {
      const status = await navigator.permissions.query({ name: target as PermissionName });
      if (status.state === 'granted') return 'granted';
      if (status.state === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'idle';
    }
  }

  getRecommendedSource(): CaptureSourceKind {
    const caps = this.detectCapabilities();
    if (caps.supportsDisplayCapture && !caps.isMobileLike) {
      return 'screen';
    }
    return caps.supportsCamera ? 'camera' : 'screen';
  }

  grantConsent(decision: Omit<ConsentDecision, 'grantedAt'>): ConsentDecision {
    const record: ConsentDecision = {
      ...decision,
      grantedAt: Date.now(),
    };
    this.currentConsent = record;
    this.recordAudit(
      'grant',
      `User granted ${decision.sourceKind} capture${decision.micConsentGranted ? ' + microphone' : ''}`,
    );
    return record;
  }

  revokeConsent(reason = 'Stopped by user'): void {
    if (this.currentConsent) {
      this.recordAudit('revoke', reason);
    }
    this.currentConsent = null;
  }

  getActiveConsent(): ConsentDecision | null {
    return this.currentConsent;
  }

  hasValidCaptureConsent(sourceKind: CaptureSourceKind): boolean {
    if (!this.currentConsent) return false;
    return (
      this.currentConsent.screenConsentGranted &&
      this.currentConsent.sourceKind === sourceKind
    );
  }

  recordActionDecision(title: string, approved: boolean): void {
    this.recordAudit(
      approved ? 'action_approved' : 'action_declined',
      `${approved ? 'Approved' : 'Declined'}: ${title}`,
    );
  }

  recordPermissionError(message: string): void {
    this.recordAudit('error', message);
  }

  getAuditLog(): ConsentAuditEntry[] {
    return [...this.auditLog];
  }

  classifyCaptureError(err: unknown, target: MediaPermissionTarget): ClassifiedPermissionError {
    const caps = this.detectCapabilities();
    return classifyMediaError(err, target, {
      isSecureContext: caps.isSecureContext,
      isInIframe: caps.isInIframe,
    });
  }

  formatCaptureError(err: unknown, sourceKind: CaptureSourceKind): string {
    return this.classifyCaptureError(err, sourceKind).userMessage;
  }

  private recordAudit(action: ConsentAuditEntry['action'], detail: string): void {
    this.auditLog.push({ action, detail, ts: Date.now() });
    if (this.auditLog.length > 50) {
      this.auditLog.shift();
    }
  }
}
