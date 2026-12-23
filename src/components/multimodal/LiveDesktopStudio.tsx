import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Hand,
  History,
  Layers,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Monitor,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pruneExpiredAnnotations } from '../../lib/multimodal/AnnotationRenderer';
import { DesktopOverlayService } from '../../lib/multimodal/DesktopOverlayService';
import { InterruptController } from '../../lib/multimodal/InterruptController';
import { PermissionManager } from '../../lib/multimodal/PermissionManager';
import { RealtimeVoiceEngine } from '../../lib/multimodal/RealtimeVoiceEngine';
import { ScreenCaptureService } from '../../lib/multimodal/ScreenCaptureService';
import {
  SessionStateManager,
  type LiveSessionSnapshot,
} from '../../lib/multimodal/SessionStateManager';
import { SpeechSynchronizationEngine } from '../../lib/multimodal/SpeechSynchronizationEngine';
import { VisionContextEngine } from '../../lib/multimodal/VisionContextEngine';
import {
  NeuroIntelligence,
  NeuroReplayEngine,
  type NeuroPrivacyPreferences,
  type SavedNeuroLiveSession,
} from '../../lib/neuro-core';
import type {
  CaptureSourceKind,
  ClassifiedPermissionError,
  CompletedExplanationRecord,
  LiveLanguageCode,
  MediaPermissionState,
  OverlayState,
  ServerToClientWsMessage,
} from '../../lib/multimodal/types';
import { GeminiLiveOrbCanvas, type GeminiVoiceState } from '../classroom/GeminiVoiceOverlay';
import { AnnotationOverlayCanvas } from './AnnotationOverlayCanvas';
import { LiveConsentModal } from './LiveConsentModal';
import { LiveDiagramCard } from './LiveDiagramCard';
import { SensitiveActionDialog } from './SensitiveActionDialog';

interface LiveDesktopStudioProps {
  authUser: User | null;
  language: LiveLanguageCode;
  voiceId: string;
  isDark: boolean;
  onLanguageChange?: (language: LiveLanguageCode) => void;
}

function formatClock(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function LiveDesktopStudio({
  authUser,
  language,
  voiceId,
  isDark,
  onLanguageChange,
}: LiveDesktopStudioProps) {
  const permissionMgr = useRef(new PermissionManager()).current;
  const captureSvc = useRef(new ScreenCaptureService()).current;
  const visionEngine = useRef(new VisionContextEngine()).current;
  const interruptCtrl = useRef(new InterruptController()).current;
  const syncEngine = useRef(new SpeechSynchronizationEngine()).current;
  const overlaySvc = useRef(new DesktopOverlayService()).current;
  const stateMgr = useRef(new SessionStateManager()).current;
  const intelligence = useRef(new NeuroIntelligence()).current;
  const replayEngine = useRef(new NeuroReplayEngine()).current;
  const voiceRef = useRef<RealtimeVoiceEngine | null>(null);
  const liveSessionIdRef = useRef<string>(`neuro_${Date.now().toString(36)}`);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastCaptionRef = useRef('');
  const liveReadyRef = useRef(false);

  const capabilities = useMemo(() => permissionMgr.detectCapabilities(), [permissionMgr]);

  const [snapshot, setSnapshot] = useState<LiveSessionSnapshot>(() => stateMgr.getSnapshot());
  const [overlayState, setOverlayState] = useState<OverlayState>(() => overlaySvc.getState());
  const [consentOpen, setConsentOpen] = useState(false);
  const [consentDefaultSource, setConsentDefaultSource] = useState<CaptureSourceKind>(() =>
    permissionMgr.getRecommendedSource(),
  );
  const [steerInput, setSteerInput] = useState('');
  const [deckTab, setDeckTab] = useState<'transcript' | 'timeline' | 'saved'>('transcript');
  const [savedSessions, setSavedSessions] = useState<SavedNeuroLiveSession[]>([]);
  const [privacyPrefs, setPrivacyPrefs] = useState<NeuroPrivacyPreferences>(() =>
    replayEngine.getPrivacyPrefs(),
  );
  const [loadedSavedSession, setLoadedSavedSession] = useState<SavedNeuroLiveSession | null>(null);
  const [loadedStepIdx, setLoadedStepIdx] = useState(0);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [videoSize, setVideoSize] = useState({ width: 1280, height: 720 });
  const [micPermission, setMicPermission] = useState<MediaPermissionState>(() => {
    if (!capabilities.isSecureContext) return 'insecure_context';
    if (capabilities.micPolicyAllowed === false) return 'policy_blocked';
    return capabilities.supportsMicrophone ? 'idle' : 'unsupported';
  });
  const [screenPermission, setScreenPermission] = useState<MediaPermissionState>(() => {
    if (!capabilities.isSecureContext) return 'insecure_context';
    if (capabilities.displayCapturePolicyAllowed === false) return 'policy_blocked';
    return capabilities.supportsDisplayCapture ? 'idle' : 'unsupported';
  });
  const [cameraPermission, setCameraPermission] = useState<MediaPermissionState>(() => {
    if (!capabilities.isSecureContext) return 'insecure_context';
    if (capabilities.cameraPolicyAllowed === false) return 'policy_blocked';
    return capabilities.supportsCamera ? 'idle' : 'unsupported';
  });
  const [lastPermissionError, setLastPermissionError] =
    useState<ClassifiedPermissionError | null>(null);
  const lastConsentOptsRef = useRef<{
    sourceKind: CaptureSourceKind;
    language: LiveLanguageCode;
    proactiveVision: boolean;
    enableMic: boolean;
  }>({
    sourceKind: permissionMgr.getRecommendedSource(),
    language,
    proactiveVision: true,
    enableMic: true,
  });

  // Passively inspect browser microphone & camera permission states WITHOUT triggering any prompt
  useEffect(() => {
    if (!capabilities.isSecureContext) return;
    let active = true;
    const cleanups: Array<() => void> = [];

    const watch = async (name: 'microphone' | 'camera') => {
      const state = await permissionMgr.queryPermissionState(name);
      if (!active) return;
      if (name === 'microphone') setMicPermission(state);
      else setCameraPermission(state);

      if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
        try {
          const status = await navigator.permissions.query({ name: name as PermissionName });
          if (!active) return;
          const handleChange = () => {
            const next: MediaPermissionState =
              status.state === 'granted'
                ? 'granted'
                : status.state === 'denied'
                  ? 'denied'
                  : 'prompt';
            if (name === 'microphone') setMicPermission(next);
            else setCameraPermission(next);
          };
          status.addEventListener?.('change', handleChange);
          cleanups.push(() => status.removeEventListener?.('change', handleChange));
        } catch {
          // Permissions API does not support querying this descriptor in some browsers
        }
      }
    };

    void watch('microphone');
    void watch('camera');

    return () => {
      active = false;
      cleanups.forEach((fn) => fn());
    };
  }, [capabilities.isSecureContext, permissionMgr]);

  // Load persisted replay history (cloud for signed-in users, localStorage for guests)
  useEffect(() => {
    let active = true;
    void replayEngine.listSessions(authUser?.uid || null).then((list) => {
      if (active) setSavedSessions(list);
    });
    return () => {
      active = false;
    };
  }, [authUser?.uid, replayEngine]);

  // Subscribe to reactive SessionStateManager
  useEffect(() => stateMgr.subscribe(setSnapshot), [stateMgr]);

  // Measure live video stage container for pixel-accurate annotation mapping
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      setStageSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Re-bind active MediaStream whenever video element mounts
  useEffect(() => {
    captureSvc.bindVideoElement(videoRef.current);
  }, [captureSvc, snapshot.isSharing, snapshot.replayingRecordId]);

  // Periodically expire timed-out live annotations and keep floating PiP synced
  useEffect(() => {
    const timer = window.setInterval(() => {
      const cur = stateMgr.getSnapshot();
      if (!cur.replayingRecordId && cur.activeAnnotations.length > 0) {
        const alive = pruneExpiredAnnotations(cur.activeAnnotations);
        if (alive.length !== cur.activeAnnotations.length) {
          stateMgr.setAnnotations(alive);
        }
      }
      if (overlaySvc.getState().pipOpen) {
        overlaySvc.syncFloatingOverlay({
          statusLabel:
            cur.connectionState === 'paused'
              ? 'PAUSED'
              : cur.isAiSpeaking
                ? 'SPEAKING'
                : cur.connectionState === 'live'
                  ? 'LIVE'
                  : cur.connectionState.toUpperCase(),
          caption: lastCaptionRef.current,
          annotationCount: cur.activeAnnotations.length,
          paused: cur.isPaused,
          muted: cur.isMuted,
        });
      }
    }, 600);
    return () => window.clearInterval(timer);
  }, [overlaySvc, stateMgr]);

  const stopSession = useCallback(
    (reason = 'Stopped by user') => {
      liveReadyRef.current = false;
      visionEngine.stop();
      captureSvc.stop();
      voiceRef.current?.stop();
      overlaySvc.closeFloatingOverlay();
      setOverlayState(overlaySvc.getState());
      syncEngine.abortActiveTurn();
      interruptCtrl.interrupt('user_stop');
      permissionMgr.revokeConsent(reason);
      stateMgr.resetForStop();
      stateMgr.clearAnnotations('all');
      stateMgr.setDiagram(null);
      stateMgr.exitReplay();
      // Reset active screen indicator back to idle (keep granted/denied browser mic state accurate)
      setScreenPermission((prev) => (prev === 'granted' ? 'idle' : prev));
    },
    [captureSvc, interruptCtrl, overlaySvc, permissionMgr, stateMgr, syncEngine, visionEngine],
  );

  // Clean up tracks & sockets on unmount
  useEffect(() => {
    return () => {
      visionEngine.stop();
      captureSvc.stop();
      voiceRef.current?.stop();
      overlaySvc.closeFloatingOverlay();
    };
  }, [captureSvc, overlaySvc, visionEngine]);

  // Handle server WebSocket messages
  const handleServerMessage = useCallback(
    (msg: ServerToClientWsMessage) => {
      switch (msg.type) {
        case 'connected':
          stateMgr.setConnectionState('connecting', 'Starting live Gemini session…');
          break;
        case 'ready':
          liveReadyRef.current = true;
          stateMgr.setConnectionState(
            stateMgr.getSnapshot().isPaused ? 'paused' : 'live',
            'Live screen & voice active',
          );
          // Immediately send one initial frame so AI sees the screen right away
          {
            const first = visionEngine.captureNow(
              videoRef.current,
              stateMgr.getSnapshot().sourceKind,
            );
            if (first) {
              voiceRef.current?.sendVideoFrame(first.base64Jpeg);
            }
          }
          break;
        case 'frame_ack':
          stateMgr.incrementFramesSent(msg.frameCount);
          break;
        case 'input_transcript':
          stateMgr.appendTranscript('user', msg.text, msg.epoch, msg.final);
          syncEngine.beginUserPrompt(msg.text, visionEngine.getLatestSnapshot()?.previewDataUrl);
          break;
        case 'output_transcript': {
          if (msg.epoch < interruptCtrl.getEpoch()) return;
          lastCaptionRef.current =
            msg.text.trim().length > 0 ? msg.text : lastCaptionRef.current;
          stateMgr.appendTranscript('assistant', msg.text, msg.epoch, msg.final);
          syncEngine.registerAssistantText(
            msg.text,
            visionEngine.getLatestSnapshot()?.previewDataUrl,
          );
          const highlighted = syncEngine.markActiveAnnotations(
            stateMgr.getSnapshot().activeAnnotations,
            msg.text,
          );
          stateMgr.setAnnotations(highlighted);
          break;
        }
        case 'annotation_add':
          if (msg.annotation.epoch < interruptCtrl.getEpoch()) return;
          stateMgr.addAnnotation({ ...msg.annotation, active: true });
          syncEngine.registerAnnotation(
            msg.annotation,
            visionEngine.getLatestSnapshot()?.previewDataUrl,
          );
          break;
        case 'annotation_clear':
          stateMgr.clearAnnotations(msg.scope);
          break;
        case 'diagram_show':
          if (msg.diagram.epoch < interruptCtrl.getEpoch()) return;
          stateMgr.setDiagram(msg.diagram);
          syncEngine.registerDiagram(msg.diagram);
          break;
        case 'confirmation_request':
          stateMgr.enqueueConfirmation(msg.prompt);
          break;
        case 'interrupted':
          interruptCtrl.interrupt('server_interrupt');
          syncEngine.abortActiveTurn();
          stateMgr.finalizeLastTranscript('assistant');
          break;
        case 'turn_complete': {
          stateMgr.finalizeLastTranscript('assistant');
          const record = syncEngine.finalizeTurn(msg.epoch);
          if (record) {
            stateMgr.pushCompletedExplanation(record);
          }
          break;
        }
        case 'error':
          liveReadyRef.current = false;
          stateMgr.setError(msg.message);
          break;
        case 'session_closed':
          liveReadyRef.current = false;
          if (stateMgr.getSnapshot().isSharing) {
            stateMgr.setConnectionState('stopped', msg.reason || 'Live session ended');
          }
          break;
        default:
          break;
      }
    },
    [interruptCtrl, stateMgr, syncEngine, visionEngine],
  );

  // Wire RealtimeVoiceEngine once and plug into NeuroIntelligence replaceable adapter
  useEffect(() => {
    const engine = new RealtimeVoiceEngine({
      onServerMessage: handleServerMessage,
      onSocketState: (wsState, detail) => {
        if (wsState === 'connecting') {
          stateMgr.setConnectionState('connecting', detail || 'Connecting live stream…');
        } else if (wsState === 'reconnecting') {
          liveReadyRef.current = false;
          stateMgr.setConnectionState('reconnecting', detail || 'Reconnecting…');
        } else if (wsState === 'closed' && stateMgr.getSnapshot().isSharing) {
          liveReadyRef.current = false;
          stateMgr.setConnectionState('error', detail || 'Connection closed.');
        }
      },
      onMicLevel: (level) => stateMgr.setMicLevel(level),
      onSpeakingChange: (speaking) => stateMgr.setAiSpeaking(speaking),
      getEpoch: () => interruptCtrl.getEpoch(),
    });
    voiceRef.current = engine;
    intelligence.setVoiceProvider(engine);
  }, [handleServerMessage, intelligence, interruptCtrl, stateMgr]);

  // Keep live language synced without reconnecting
  useEffect(() => {
    if (liveReadyRef.current && stateMgr.getSnapshot().isSharing) {
      voiceRef.current?.sendContextUpdate({ language });
    }
  }, [language, stateMgr]);

  const handleOpenConsent = (source: CaptureSourceKind) => {
    setConsentDefaultSource(source);
    setConsentOpen(true);
  };

  /**
   * Explicitly requests microphone permission directly inside a user click handler.
   * Never called automatically on mount or repeated on failure.
   */
  const handleRequestMicOnly = useCallback(async () => {
    const blocked = permissionMgr.assertCanRequestCapture('microphone');
    if (blocked) {
      setMicPermission(blocked.permissionState);
      setLastPermissionError(blocked);
      permissionMgr.recordPermissionError(`${blocked.errorName}: ${blocked.userMessage}`);
      return;
    }

    setMicPermission('requesting');
    setLastPermissionError(null);
    const engine = voiceRef.current;
    if (!engine) return;

    try {
      await engine.startMic();
      setMicPermission('granted');
      // If a live session is already running, unmute right away; otherwise release hardware cleanly until live starts
      if (stateMgr.getSnapshot().isSharing) {
        engine.setMicMuted(false);
        stateMgr.setMuted(false);
        stateMgr.appendTranscript(
          'system',
          'Microphone connected — you can speak now.',
          interruptCtrl.getEpoch(),
          true,
        );
      } else {
        engine.releaseMic();
      }
    } catch (err) {
      const classified = permissionMgr.classifyCaptureError(err, 'microphone');
      console.warn('[CONAN NEURO microphone permission]', classified.errorName, classified.rawMessage);
      setMicPermission(classified.permissionState);
      setLastPermissionError(classified);
      permissionMgr.recordPermissionError(`${classified.errorName}: ${classified.userMessage}`);
      if (stateMgr.getSnapshot().isSharing) {
        stateMgr.setMuted(true);
        stateMgr.appendTranscript(
          'system',
          `${classified.userMessage} Click Retry Mic to try again.`,
          interruptCtrl.getEpoch(),
          true,
        );
      }
    }
  }, [interruptCtrl, permissionMgr, stateMgr]);

  const handleConfirmConsent = async (opts: {
    sourceKind: CaptureSourceKind;
    language: LiveLanguageCode;
    proactiveVision: boolean;
    enableMic: boolean;
  }) => {
    lastConsentOptsRef.current = opts;
    setConsentOpen(false);
    setLastPermissionError(null);
    onLanguageChange?.(opts.language);

    // 1. Synchronous pre-flight check (secure context, Permissions Policy, API availability)
    const preflightError = permissionMgr.assertCanRequestCapture(opts.sourceKind);
    if (preflightError) {
      if (opts.sourceKind === 'screen') setScreenPermission(preflightError.permissionState);
      else setCameraPermission(preflightError.permissionState);
      setLastPermissionError(preflightError);
      permissionMgr.recordPermissionError(`${preflightError.errorName}: ${preflightError.userMessage}`);
      stateMgr.setSharing(false);
      stateMgr.setError(`${preflightError.userMessage} ${preflightError.hint}`);
      return;
    }

    permissionMgr.grantConsent({
      sourceKind: opts.sourceKind,
      screenConsentGranted: true,
      micConsentGranted: opts.enableMic,
      proactiveVision: opts.proactiveVision,
      language: opts.language,
      voiceId,
    });

    liveSessionIdRef.current = `neuro_${Date.now().toString(36)}`;
    setLoadedSavedSession(null);
    stateMgr.exitReplay();
    stateMgr.setSourceKind(opts.sourceKind);
    stateMgr.setError('');
    stateMgr.setConnectionState('connecting', 'Waiting for browser capture permission…');

    if (opts.sourceKind === 'screen') setScreenPermission('requesting');
    else setCameraPermission('requesting');

    // Start auth token fetch in PARALLEL so we NEVER insert an await before getDisplayMedia()/getUserMedia()!
    const idTokenPromise: Promise<string | null> = authUser
      ? authUser.getIdToken().catch(() => null)
      : Promise.resolve(null);

    // 2. Call captureSvc.start() synchronously within the explicit click event to preserve Chrome user activation
    let info;
    try {
      info = await captureSvc.start(opts.sourceKind, () => {
        stopSession('Browser stop-sharing button clicked');
      });
    } catch (err) {
      const classified = permissionMgr.classifyCaptureError(err, opts.sourceKind);
      console.warn(
        `[CONAN NEURO ${opts.sourceKind} permission]`,
        classified.errorName,
        classified.rawMessage,
      );
      if (opts.sourceKind === 'screen') setScreenPermission(classified.permissionState);
      else setCameraPermission(classified.permissionState);
      setLastPermissionError(classified);
      permissionMgr.recordPermissionError(`${classified.errorName}: ${classified.userMessage}`);
      captureSvc.stop();
      voiceRef.current?.stop();
      stateMgr.setSharing(false);
      stateMgr.setError(`${classified.userMessage} ${classified.hint}`);
      return;
    }

    if (opts.sourceKind === 'screen') setScreenPermission('granted');
    else setCameraPermission('granted');

    setVideoSize({ width: info.width, height: info.height });
    stateMgr.setSharing(true);
    stateMgr.setPaused(false);

    // 3. Request microphone separately so a mic denial/dismissal never kills the active screen share
    let micActive = false;
    if (opts.enableMic) {
      const micPreflight = permissionMgr.assertCanRequestCapture('microphone');
      if (micPreflight) {
        setMicPermission(micPreflight.permissionState);
        setLastPermissionError(micPreflight);
        permissionMgr.recordPermissionError(
          `${micPreflight.errorName}: ${micPreflight.userMessage}`,
        );
      } else {
        setMicPermission('requesting');
        try {
          await voiceRef.current?.startMic();
          micActive = true;
          setMicPermission('granted');
        } catch (micErr) {
          const classifiedMic = permissionMgr.classifyCaptureError(micErr, 'microphone');
          console.warn(
            '[CONAN NEURO microphone permission]',
            classifiedMic.errorName,
            classifiedMic.rawMessage,
          );
          setMicPermission(classifiedMic.permissionState);
          setLastPermissionError(classifiedMic);
          permissionMgr.recordPermissionError(
            `${classifiedMic.errorName}: ${classifiedMic.userMessage}`,
          );
          stateMgr.appendTranscript(
            'system',
            `${classifiedMic.userMessage} Click "Allow Mic" above to retry microphone only — screen sharing stays active.`,
            interruptCtrl.getEpoch(),
            true,
          );
        }
      }
    }

    stateMgr.setMuted(!micActive);

    try {
      const idToken = await idTokenPromise;
      const provider = intelligence.getVoiceProvider();
      await provider?.connectAndStart({
        language: opts.language,
        voiceId,
        sourceKind: opts.sourceKind,
        proactiveVision: opts.proactiveVision,
        idToken,
        enableMic: false, // Mic already handled above with separate classification
      });

      visionEngine.start(
        () => videoRef.current,
        opts.sourceKind,
        (frame) => {
          if (liveReadyRef.current) {
            const transition = intelligence.decisionEngine.assessScreenTransition(frame.diffScore);
            if (transition.majorTabOrWindowSwitch) {
              stateMgr.clearAnnotations('all');
            }
            voiceRef.current?.sendVideoFrame(frame.base64Jpeg, transition.majorTabOrWindowSwitch);
          }
        },
        () =>
          !liveReadyRef.current ||
          captureSvc.isPaused() ||
          Boolean(stateMgr.getSnapshot().replayingRecordId),
      );
    } catch (connErr) {
      const msg =
        connErr instanceof Error ? connErr.message : 'Unable to start live WebSocket session.';
      console.warn('[CONAN NEURO live session start]', msg);
      captureSvc.stop();
      voiceRef.current?.stop();
      stateMgr.setSharing(false);
      setScreenPermission((prev) => (prev === 'granted' ? 'idle' : prev));
      stateMgr.setError(msg);
    }
  };

  const handleRetryPermission = () => {
    if (lastPermissionError?.target === 'microphone') {
      void handleRequestMicOnly();
      return;
    }
    const targetSource: CaptureSourceKind =
      lastPermissionError?.target === 'camera'
        ? 'camera'
        : lastPermissionError?.target === 'screen'
          ? 'screen'
          : lastConsentOptsRef.current.sourceKind;
    void handleConfirmConsent({
      ...lastConsentOptsRef.current,
      sourceKind: targetSource,
    });
  };

  const handleTogglePause = () => {
    const next = !stateMgr.getSnapshot().isPaused;
    captureSvc.setPaused(next);
    stateMgr.setPaused(next);
  };

  const handleToggleMute = () => {
    const next = !stateMgr.getSnapshot().isMuted;
    voiceRef.current?.setMicMuted(next);
    stateMgr.setMuted(next);
  };

  const handleInterrupt = () => {
    interruptCtrl.interrupt('user_barge_in');
    syncEngine.abortActiveTurn();
    voiceRef.current?.sendInterrupt();
    stateMgr.finalizeLastTranscript('assistant');
    stateMgr.appendTranscript('system', 'Interrupted — listening for your next instruction.', interruptCtrl.getEpoch(), true);
  };

  const handleSteerSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = steerInput.trim();
    if (!clean) return;
    setSteerInput('');

    // Force an immediate fresh frame so steering uses the latest screen
    const freshFrame = visionEngine.captureNow(videoRef.current, snapshot.sourceKind);
    if (freshFrame && liveReadyRef.current) {
      const transition = intelligence.decisionEngine.assessScreenTransition(freshFrame.diffScore);
      voiceRef.current?.sendVideoFrame(freshFrame.base64Jpeg, transition.majorTabOrWindowSwitch);
    }

    // Dual-core routing: fast Decision Engine + structured Planner for visual explanations
    const dispatched = intelligence.prepareInstruction(clean, {
      hasActiveScreen: snapshot.isSharing,
      isAiSpeaking: snapshot.isAiSpeaking,
    });

    const ev = interruptCtrl.steer(clean);
    syncEngine.abortActiveTurn();
    syncEngine.beginUserPrompt(clean, freshFrame?.previewDataUrl);
    stateMgr.finalizeLastTranscript('assistant');
    stateMgr.appendTranscript('user', clean, ev.epoch, true);
    if (dispatched.decision.shouldClearOldAnnotations) {
      stateMgr.clearAnnotations('all');
    }

    if (snapshot.isAiSpeaking) {
      voiceRef.current?.sendInterrupt(dispatched.outboundPrompt);
    } else {
      voiceRef.current?.sendText(dispatched.outboundPrompt);
    }
  };

  const handleToggleFloatingOverlay = async () => {
    if (overlayState.pipOpen) {
      overlaySvc.closeFloatingOverlay();
      setOverlayState(overlaySvc.getState());
      return;
    }
    const opened = await overlaySvc.openFloatingOverlay({
      onTogglePause: handleTogglePause,
      onToggleMute: handleToggleMute,
      onStop: () => stopSession('Stopped from floating overlay'),
      onClosed: () => setOverlayState(overlaySvc.getState()),
    });
    if (opened) {
      setOverlayState(overlaySvc.getState());
    }
  };

  const handleToggleOverlayVisible = () => {
    setOverlayState(overlaySvc.updateOverlay({ visible: !overlayState.visible }));
  };

  const handleReplayRecord = (record: CompletedExplanationRecord) => {
    stateMgr.enterReplay(record);
    setDeckTab('timeline');
  };

  const handleConfirmationDecision = (id: string, approved: boolean) => {
    const prompt = snapshot.pendingConfirmations.find((p) => p.id === id);
    if (prompt) {
      permissionMgr.recordActionDecision(prompt.actionTitle, approved);
    }
    stateMgr.resolveConfirmation(id);
    voiceRef.current?.sendConfirmationResponse(id, approved);
  };

  // Auto-save replay metadata (no raw frames) when new completed turns arrive
  useEffect(() => {
    if (snapshot.timeline.length === 0 || !privacyPrefs.saveSessions || privacyPrefs.retention === 'session_only') {
      return;
    }
    const timer = window.setTimeout(() => {
      void replayEngine
        .saveSession({
          uid: authUser?.uid || null,
          sessionId: liveSessionIdRef.current,
          sourceKind: snapshot.sourceKind,
          steps: snapshot.timeline,
          transcript: snapshot.transcript,
        })
        .then((saved) => {
          if (saved) {
            setSavedSessions((prev) => [saved, ...prev.filter((s) => s.id !== saved.id)].slice(0, 25));
          }
        });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [
    authUser?.uid,
    privacyPrefs.retention,
    privacyPrefs.saveSessions,
    replayEngine,
    snapshot.sourceKind,
    snapshot.timeline,
    snapshot.transcript,
  ]);

  const handleOpenSavedSession = (session: SavedNeuroLiveSession) => {
    setLoadedSavedSession(session);
    setLoadedStepIdx(0);
    const first = session.steps[0];
    if (first) {
      stateMgr.enterReplay(first);
    }
    setDeckTab('saved');
  };

  const handleStepSavedSession = (delta: number) => {
    if (!loadedSavedSession || loadedSavedSession.steps.length === 0) return;
    const nextIdx = Math.max(0, Math.min(loadedSavedSession.steps.length - 1, loadedStepIdx + delta));
    setLoadedStepIdx(nextIdx);
    const step = loadedSavedSession.steps[nextIdx];
    if (step) stateMgr.enterReplay(step);
  };

  const handleUpdatePrivacy = (patch: Partial<NeuroPrivacyPreferences>) => {
    setPrivacyPrefs(replayEngine.updatePrivacyPrefs(patch));
  };

  const handleDeleteSavedSession = (id: string) => {
    void replayEngine.deleteSession(authUser?.uid || null, id);
    setSavedSessions((prev) => prev.filter((s) => s.id !== id));
    if (loadedSavedSession?.id === id) {
      setLoadedSavedSession(null);
      stateMgr.exitReplay();
    }
  };

  const handleClearAllSavedSessions = () => {
    void replayEngine.clearAllSessions(authUser?.uid || null);
    setSavedSessions([]);
    setLoadedSavedSession(null);
    stateMgr.exitReplay();
  };

  const replayingRecord = useMemo(() => {
    if (loadedSavedSession && loadedSavedSession.steps[loadedStepIdx]) {
      return loadedSavedSession.steps[loadedStepIdx];
    }
    return snapshot.replayingRecordId
      ? snapshot.timeline.find((r) => r.id === snapshot.replayingRecordId) || null
      : null;
  }, [loadedSavedSession, loadedStepIdx, snapshot.replayingRecordId, snapshot.timeline]);

  const orbState: GeminiVoiceState = snapshot.isAiSpeaking
    ? 'speaking'
    : snapshot.connectionState === 'connecting' || snapshot.connectionState === 'reconnecting'
      ? 'thinking'
      : snapshot.isSharing && !snapshot.isMuted && !snapshot.isPaused
        ? 'listening'
        : 'idle';

  const isSessionActive =
    snapshot.isSharing ||
    snapshot.connectionState === 'connecting' ||
    snapshot.connectionState === 'reconnecting' ||
    snapshot.connectionState === 'live' ||
    snapshot.connectionState === 'paused';

  const activeConfirmPrompt = snapshot.pendingConfirmations[0] || null;

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-zinc-50 dark:bg-[#09090B]">
      {/* Visible Live Sharing Bar (always shown while capturing or reconnecting) */}
      {(isSessionActive || replayingRecord) && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-white px-4 py-2 dark:border-zinc-800 dark:bg-[#0D0D10]">
          <div className="flex items-center gap-2.5 text-xs">
            {replayingRecord ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-sky-600 dark:text-sky-400">
                <History className="h-3.5 w-3.5" />
                Replaying: {replayingRecord.title}
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 font-semibold text-zinc-900 dark:text-zinc-100">
                <span
                  className={`h-2 w-2 rounded-full ${
                    snapshot.connectionState === 'live'
                      ? 'bg-emerald-500 animate-pulse'
                      : snapshot.connectionState === 'paused'
                        ? 'bg-amber-500'
                        : 'bg-sky-500'
                  }`}
                />
                {snapshot.sourceKind === 'screen' ? 'Sharing Screen' : 'Live Camera'}
              </span>
            )}
            {!replayingRecord && (
              <span className="hidden text-zinc-500 sm:inline dark:text-zinc-400">
                {snapshot.statusDetail}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {replayingRecord ? (
              <button
                type="button"
                onClick={() => stateMgr.exitReplay()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Back to Live
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  {snapshot.isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">{snapshot.isPaused ? 'Resume' : 'Pause'}</span>
                </button>

                {!voiceRef.current?.hasLiveMic() && micPermission !== 'policy_blocked' && micPermission !== 'insecure_context' && (
                  <button
                    type="button"
                    onClick={() => void handleRequestMicOnly()}
                    title="Request microphone permission separately"
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-500/45 bg-blue-500/12 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-500/20 dark:text-blue-300"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    <span>{micPermission === 'denied' || micPermission === 'dismissed' || micPermission === 'in_use' ? 'Retry Mic' : 'Allow Mic'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleMute}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                    snapshot.isMuted
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      : 'border-zinc-200 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800'
                  }`}
                >
                  {snapshot.isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">{snapshot.isMuted ? 'Unmute' : 'Mute'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleOverlayVisible}
                  title="Toggle transparent screen annotations"
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  {overlayState.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  <span className="hidden md:inline">Overlay</span>
                </button>

                {overlayState.pipSupported && (
                  <button
                    type="button"
                    onClick={() => void handleToggleFloatingOverlay()}
                    title="Pop out always-on-top floating companion overlay"
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                      overlayState.pipOpen
                        ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : 'border-zinc-200 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <PictureInPicture2 className="h-3.5 w-3.5" />
                    <span className="hidden lg:inline">Float</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => stateMgr.clearAnnotations('all')}
                  title="Clear drawn annotations"
                  className="inline-flex items-center rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  aria-label="Clear annotations"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => stopSession('Stopped by user')}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>Stop</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Primary Live Screen + Transparent Annotation Stage */}
        <section className="relative flex min-h-[260px] flex-1 flex-col bg-zinc-950/95 lg:min-h-0">
          <div ref={stageRef} className="relative flex h-full w-full items-center justify-center overflow-hidden">
            {replayingRecord ? (
              replayingRecord.framePreviewDataUrl ? (
                <img
                  src={replayingRecord.framePreviewDataUrl}
                  alt={`Snapshot from ${replayingRecord.title}`}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="max-w-md px-6 text-center text-sm text-zinc-300">
                  No screen snapshot saved for this turn. Read the transcript and view annotations on the right.
                </div>
              )
            ) : snapshot.isSharing ? (
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  if (v.videoWidth > 0 && v.videoHeight > 0) {
                    setVideoSize({ width: v.videoWidth, height: v.videoHeight });
                  }
                }}
                className={`h-full w-full object-contain transition-opacity duration-200 ${
                  snapshot.isPaused ? 'opacity-35' : 'opacity-100'
                }`}
              />
            ) : (
              /* Clean Dark Graphite Launch Surface */
              <div className="flex h-full w-full flex-col items-center justify-center bg-zinc-50 px-6 py-10 text-center dark:bg-[#0B0C10]">
                <div className="max-w-lg space-y-6">
                  <div>
                    <p className="text-xs font-medium tracking-[0.14em] text-blue-600 uppercase dark:text-blue-400">
                      CONAN NEURO · Phase 1 Web
                    </p>
                    <h2 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-100 [text-wrap:balance]">
                      Share your screen. Speak naturally. Watch live annotations.
                    </h2>
                    <p className="mt-2.5 text-sm text-zinc-600 dark:text-zinc-400">
                      Dual-core Decision + Planner architecture tracks changing screens, draws synced
                      step markers and pointers directly over your feed, and supports instant barge-in.
                    </p>
                  </div>

                  {!capabilities.isSecureContext && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-left text-xs text-rose-700 dark:text-rose-200">
                      <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <p className="font-semibold">
                          Insecure context ({capabilities.protocol || 'HTTP'})
                        </p>
                        <p className="mt-0.5 text-[11px] opacity-90">
                          Chrome blocks microphone, camera, and screen sharing unless served over
                          HTTPS or localhost.
                        </p>
                      </div>
                    </div>
                  )}

                  {capabilities.isSecureContext &&
                    capabilities.isInIframe &&
                    (capabilities.displayCapturePolicyAllowed === false ||
                      capabilities.micPolicyAllowed === false ||
                      capabilities.cameraPolicyAllowed === false) && (
                      <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-left text-xs text-amber-800 dark:text-amber-200">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                        <div>
                          <p className="font-semibold">Embedded iframe permission restriction</p>
                          <p className="mt-0.5 text-[11px] opacity-90">
                            This preview frame blocks{' '}
                            {[
                              capabilities.displayCapturePolicyAllowed === false
                                ? 'screen sharing (display-capture)'
                                : null,
                              capabilities.cameraPolicyAllowed === false ? 'camera' : null,
                              capabilities.micPolicyAllowed === false ? 'microphone' : null,
                            ]
                              .filter(Boolean)
                              .join(', ')}
                            . Open this app directly in its own Chrome desktop tab to use live
                            permissions.
                          </p>
                        </div>
                      </div>
                    )}

                  {/* Explicit Permission Status Panel */}
                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-200 bg-white/80 p-3 text-left text-[11px] dark:border-zinc-800 dark:bg-zinc-900/60">
                    <div>
                      <p className="text-zinc-500 dark:text-zinc-400">Connection</p>
                      <p
                        className={`mt-0.5 inline-flex items-center gap-1 font-semibold ${
                          capabilities.isSecureContext
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {capabilities.isSecureContext ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        )}
                        {capabilities.isSecureContext ? 'HTTPS / Local' : 'Insecure HTTP'}
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-500 dark:text-zinc-400">Screen Share</p>
                      <p
                        className={`mt-0.5 font-semibold ${
                          screenPermission === 'granted'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : screenPermission === 'denied' ||
                                screenPermission === 'policy_blocked' ||
                                screenPermission === 'insecure_context' ||
                                screenPermission === 'unsupported' ||
                                screenPermission === 'error'
                              ? 'text-rose-600 dark:text-rose-400'
                              : screenPermission === 'dismissed' ||
                                  screenPermission === 'in_use' ||
                                  screenPermission === 'unavailable' ||
                                  screenPermission === 'requesting'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {screenPermission === 'granted'
                          ? 'Allowed'
                          : screenPermission === 'requesting'
                            ? 'Waiting…'
                            : screenPermission === 'denied'
                              ? 'Denied'
                              : screenPermission === 'dismissed'
                                ? 'Dismissed'
                                : screenPermission === 'unavailable'
                                  ? 'Not Found'
                                  : screenPermission === 'in_use'
                                    ? 'In Use'
                                    : screenPermission === 'policy_blocked'
                                      ? 'Policy Blocked'
                                      : screenPermission === 'insecure_context'
                                        ? 'Needs HTTPS'
                                        : screenPermission === 'unsupported'
                                          ? 'Unsupported'
                                          : screenPermission === 'error'
                                            ? 'Error'
                                            : 'Ready'}
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-500 dark:text-zinc-400">Microphone</p>
                      <p
                        className={`mt-0.5 font-semibold ${
                          micPermission === 'granted'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : micPermission === 'denied' ||
                                micPermission === 'policy_blocked' ||
                                micPermission === 'insecure_context' ||
                                micPermission === 'unsupported' ||
                                micPermission === 'error'
                              ? 'text-rose-600 dark:text-rose-400'
                              : micPermission === 'dismissed' ||
                                  micPermission === 'in_use' ||
                                  micPermission === 'unavailable' ||
                                  micPermission === 'requesting'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {micPermission === 'granted'
                          ? 'Allowed'
                          : micPermission === 'requesting'
                            ? 'Waiting…'
                            : micPermission === 'denied'
                              ? 'Denied'
                              : micPermission === 'dismissed'
                                ? 'Dismissed'
                                : micPermission === 'unavailable'
                                  ? 'Not Found'
                                  : micPermission === 'in_use'
                                    ? 'In Use'
                                    : micPermission === 'policy_blocked'
                                      ? 'Policy Blocked'
                                      : micPermission === 'insecure_context'
                                        ? 'Needs HTTPS'
                                        : micPermission === 'unsupported'
                                          ? 'Unsupported'
                                          : micPermission === 'prompt'
                                            ? 'Will Prompt'
                                            : micPermission === 'error'
                                              ? 'Error'
                                              : 'Ready'}
                      </p>
                    </div>
                  </div>

                  {(snapshot.errorMessage || lastPermissionError) && (
                    <div className="space-y-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-left text-xs text-rose-700 dark:text-rose-200">
                      <p className="font-semibold">
                        {lastPermissionError ? lastPermissionError.userMessage : snapshot.errorMessage}
                      </p>
                      {lastPermissionError && (
                        <>
                          <p className="text-[11px] opacity-90">{lastPermissionError.hint}</p>
                          <p className="font-mono text-[10px] opacity-75">
                            Browser error: {lastPermissionError.errorName}
                            {lastPermissionError.rawMessage ? ` — ${lastPermissionError.rawMessage}` : ''}
                          </p>
                        </>
                      )}
                      {(!lastPermissionError || lastPermissionError.retryable) && (
                        <button
                          type="button"
                          onClick={handleRetryPermission}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-rose-500"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Retry Permission
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex flex-col items-stretch justify-center gap-3 sm:flex-row">
                    {capabilities.supportsDisplayCapture && (
                      <button
                        type="button"
                        disabled={capabilities.displayCapturePolicyAllowed === false}
                        onClick={() => handleOpenConsent('screen')}
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Monitor className="h-4 w-4" />
                        Start Live Screen
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!capabilities.supportsCamera || capabilities.cameraPolicyAllowed === false}
                      onClick={() => handleOpenConsent('camera')}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                        capabilities.supportsDisplayCapture
                          ? 'border border-zinc-200 bg-white text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800'
                          : 'bg-blue-600 text-white hover:bg-blue-500'
                      }`}
                    >
                      <Camera className="h-4 w-4" />
                      {capabilities.supportsDisplayCapture ? 'Use Live Camera' : 'Start Live Camera'}
                    </button>

                    {capabilities.supportsMicrophone &&
                      capabilities.micPolicyAllowed !== false &&
                      micPermission !== 'granted' && (
                        <button
                          type="button"
                          onClick={() => void handleRequestMicOnly()}
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <Mic className="h-4 w-4" />
                          {micPermission === 'denied' || micPermission === 'dismissed'
                            ? 'Retry Mic'
                            : 'Allow Mic'}
                        </button>
                      )}
                  </div>

                  {!capabilities.supportsDisplayCapture && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      This browser context doesn’t support desktop screen sharing — Live Camera lets
                      you point at notebooks, textbooks, or another screen with the same voice and
                      overlay tools.
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span>Explicit click required before capture</span>
                    <span>Adaptive ≤1 FPS frame analysis</span>
                    <span>Encrypted server relay · No raw video saved</span>
                  </div>
                </div>
              </div>
            )}

            {/* Pixel-Locked Transparent SVG Annotation Overlay */}
            {(snapshot.isSharing || replayingRecord) && (
              <AnnotationOverlayCanvas
                annotations={snapshot.activeAnnotations}
                containerWidth={stageSize.width}
                containerHeight={stageSize.height}
                videoWidth={videoSize.width}
                videoHeight={videoSize.height}
                visible={overlayState.visible}
                opacity={overlayState.opacity}
                showLabels={overlayState.showLabels}
              />
            )}

            {snapshot.isPaused && snapshot.isSharing && !replayingRecord && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="rounded-xl border border-amber-500/40 bg-zinc-950/90 px-4 py-2 text-xs font-semibold text-amber-300">
                  Sharing Paused — Resume when ready
                </div>
              </div>
            )}

            {snapshot.connectionState === 'connecting' && (
              <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
                <div className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950/90 px-3.5 py-2 text-xs text-zinc-200">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                  Connecting real-time vision &amp; voice…
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right Companion Deck (Voice Orb + Diagram + Transcript + Interrupt/Steer + Replay Timeline) */}
        <aside className="flex w-full shrink-0 flex-col border-t border-zinc-200 bg-white lg:w-[390px] lg:border-t-0 lg:border-l dark:border-zinc-800 dark:bg-[#0C0C0F]">
          {/* Compact Voice Identity + Interrupt Trigger */}
          <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <div className="flex items-center gap-3 min-w-0">
              <GeminiLiveOrbCanvas
                state={orbState}
                audioLevel={snapshot.micLevel}
                isDark={isDark}
                size={46}
                className="shrink-0"
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {snapshot.isAiSpeaking
                    ? 'Speaking live…'
                    : snapshot.connectionState === 'live'
                      ? 'Watching & listening'
                      : snapshot.connectionState === 'paused'
                        ? 'Paused'
                        : snapshot.connectionState === 'connecting' || snapshot.connectionState === 'reconnecting'
                          ? 'Connecting…'
                          : 'Standby'}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {snapshot.activeAnnotations.length} annotations · {snapshot.framesSent} frames
                </p>
              </div>
            </div>

            {isSessionActive && (
              <button
                type="button"
                onClick={handleInterrupt}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                title="Stop current response immediately and keep screen context"
              >
                <Hand className="h-3.5 w-3.5" />
                Interrupt
              </button>
            )}
          </div>

          {/* Synchronized Visual Diagram Card */}
          {snapshot.activeDiagram && (
            <div className="border-b border-zinc-200 p-3 dark:border-zinc-800">
              <LiveDiagramCard
                diagram={snapshot.activeDiagram}
                onDismiss={() => stateMgr.setDiagram(null)}
              />
            </div>
          )}

          {/* Deck Tabs */}
          <div className="flex border-b border-zinc-200 px-2 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setDeckTab('transcript')}
              className={`flex items-center gap-1 border-b-2 px-2.5 py-2 text-xs font-medium transition-colors ${
                deckTab === 'transcript'
                  ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Live
            </button>
            <button
              type="button"
              onClick={() => setDeckTab('timeline')}
              className={`flex items-center gap-1 border-b-2 px-2.5 py-2 text-xs font-medium transition-colors ${
                deckTab === 'timeline'
                  ? 'border-violet-500 text-violet-600 dark:text-violet-400'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Steps ({snapshot.timeline.length})
            </button>
            <button
              type="button"
              onClick={() => setDeckTab('saved')}
              className={`flex items-center gap-1 border-b-2 px-2.5 py-2 text-xs font-medium transition-colors ${
                deckTab === 'saved'
                  ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              History ({savedSessions.length})
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
            {deckTab === 'transcript' ? (
              snapshot.transcript.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  Start sharing your screen or camera and ask a question by voice or below.
                </p>
              ) : (
                <div className="space-y-3">
                  {snapshot.transcript.map((item) => (
                    <div key={item.id} className="space-y-1">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-zinc-400">
                        {item.role === 'user'
                          ? 'You'
                          : item.role === 'system'
                            ? 'Session'
                            : 'CONAN NEURO'}{' '}
                        · {formatClock(item.ts)}
                      </p>
                      <p
                        className={`text-xs leading-relaxed ${
                          item.role === 'user'
                            ? 'rounded-lg bg-zinc-100 px-3 py-2 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100'
                            : item.role === 'system'
                              ? 'italic text-amber-600 dark:text-amber-400'
                              : 'text-zinc-800 dark:text-zinc-200'
                        }`}
                      >
                        {item.text}
                      </p>
                    </div>
                  ))}
                </div>
              )
            ) : deckTab === 'timeline' ? (
              snapshot.timeline.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  Completed explanations appear here so you can replay their screen snapshot,
                  transcript, and annotations anytime.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {snapshot.timeline.map((rec) => {
                    const active = snapshot.replayingRecordId === rec.id;
                    return (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => {
                          setLoadedSavedSession(null);
                          handleReplayRecord(rec);
                        }}
                        className={`w-full rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-blue-500 bg-blue-500/10'
                            : 'border-zinc-200 bg-zinc-50/70 hover:border-blue-500/50 dark:border-zinc-800 dark:bg-zinc-900/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="line-clamp-1 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {rec.title}
                          </p>
                          <span className="shrink-0 text-[10px] text-zinc-400">
                            {formatClock(rec.endedAt)}
                          </span>
                        </div>
                        {rec.transcriptText && (
                          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                            {rec.transcriptText}
                          </p>
                        )}
                        <p className="mt-1.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                          Replay · {rec.annotations.length} annotation
                          {rec.annotations.length === 1 ? '' : 's'}
                          {rec.diagram ? ` · ${rec.diagram.kind}` : ''}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )
            ) : (
              <div className="space-y-3">
                {/* Explicit Privacy & Retention Controls */}
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-3 text-[11px] dark:border-zinc-800 dark:bg-zinc-900/70">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                      Save session replay
                    </span>
                    <input
                      type="checkbox"
                      checked={privacyPrefs.saveSessions}
                      onChange={(e) => handleUpdatePrivacy({ saveSessions: e.target.checked })}
                      className="h-4 w-4 accent-blue-600"
                      aria-label="Save session replay history"
                    />
                  </div>
                  <p className="mt-1 text-zinc-500 dark:text-zinc-400">
                    Saves transcripts, annotations &amp; diagrams only. Raw video frames are never uploaded to storage.
                  </p>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <select
                      value={privacyPrefs.retention}
                      onChange={(e) =>
                        handleUpdatePrivacy({
                          retention: e.target.value as NeuroPrivacyPreferences['retention'],
                        })
                      }
                      aria-label="Session retention policy"
                      className="rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] text-zinc-800 outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                    >
                      <option value="session_only">Session only</option>
                      <option value="7d">Keep 7 days</option>
                      <option value="30d">Keep 30 days</option>
                    </select>
                    {savedSessions.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearAllSavedSessions}
                        className="rounded-lg border border-rose-500/30 px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                </div>

                {/* Step-by-Step Scrubber for Loaded Saved Session */}
                {loadedSavedSession && loadedSavedSession.steps.length > 0 && (
                  <div className="rounded-xl border border-blue-500/35 bg-blue-500/8 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                        Step {loadedStepIdx + 1} / {loadedSavedSession.steps.length}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={loadedStepIdx <= 0}
                          onClick={() => handleStepSavedSession(-1)}
                          aria-label="Previous replay step"
                          className="rounded-md border border-zinc-300 p-1 disabled:opacity-40 dark:border-zinc-700"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={loadedStepIdx >= loadedSavedSession.steps.length - 1}
                          onClick={() => handleStepSavedSession(1)}
                          aria-label="Next replay step"
                          className="rounded-md border border-zinc-300 p-1 disabled:opacity-40 dark:border-zinc-700"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-700 dark:text-zinc-300">
                      {loadedSavedSession.steps[loadedStepIdx]?.transcriptText ||
                        loadedSavedSession.steps[loadedStepIdx]?.title}
                    </p>
                  </div>
                )}

                {savedSessions.length === 0 ? (
                  <p className="py-5 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    No saved sessions yet. Completed live explanations save automatically when enabled.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {savedSessions.map((sess) => {
                      const isLoaded = loadedSavedSession?.id === sess.id;
                      return (
                        <div
                          key={sess.id}
                          className={`flex items-start justify-between gap-2 rounded-xl border p-2.5 ${
                            isLoaded
                              ? 'border-blue-500 bg-blue-500/10'
                              : 'border-zinc-200 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-900/60'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenSavedSession(sess)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                              {sess.title}
                            </p>
                            <p className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                              {sess.stepCount} steps · {sess.annotationCount} annotations ·{' '}
                              {sess.source === 'cloud' ? 'Synced' : 'Local'}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSavedSession(sess.id)}
                            aria-label={`Delete session ${sess.title}`}
                            className="rounded p-1 text-zinc-400 hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Interrupt & Steer Input Bar */}
          <form
            onSubmit={handleSteerSubmit}
            className="border-t border-zinc-200 p-3 dark:border-zinc-800"
          >
            <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 focus-within:border-blue-500 dark:border-zinc-800 dark:bg-zinc-900">
              <input
                type="text"
                value={steerInput}
                onChange={(e) => setSteerInput(e.target.value)}
                disabled={!isSessionActive}
                placeholder={
                  isSessionActive
                    ? 'Type to steer or interrupt…'
                    : 'Start live session to type or speak…'
                }
                className="min-w-0 flex-1 bg-transparent py-1 text-xs text-zinc-900 placeholder-zinc-400 outline-none disabled:opacity-50 dark:text-zinc-100"
              />
              <button
                type="submit"
                disabled={!isSessionActive || !steerInput.trim()}
                aria-label="Send steering instruction"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:bg-zinc-300 disabled:text-zinc-500 dark:disabled:bg-zinc-800"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        </aside>
      </div>

      {/* Explicit Consent Modal */}
      <LiveConsentModal
        open={consentOpen}
        capabilities={capabilities}
        initialSource={consentDefaultSource}
        initialLanguage={language}
        micPermission={micPermission}
        screenPermission={screenPermission}
        cameraPermission={cameraPermission}
        onCancel={() => setConsentOpen(false)}
        onRequestMicOnly={() => void handleRequestMicOnly()}
        onConfirm={(opts) => void handleConfirmConsent(opts)}
      />

      {/* Explicit Confirmation Before Sensitive Actions */}
      <SensitiveActionDialog
        prompt={activeConfirmPrompt}
        onDecision={handleConfirmationDecision}
      />
    </div>
  );
}
