import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Eye,
  History,
  Lock,
  Mic,
  Monitor,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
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
  NeuroVoiceCommandRouter,
  WebInWindowNotchAdapter,
  parseVoiceCommand,
  type NeuroPrivacyPreferences,
  type NotchPositionOffset,
  type ParsedVoiceCommand,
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
import { AnnotationOverlayCanvas } from './AnnotationOverlayCanvas';
import { ConanFloatingNotch } from './ConanFloatingNotch';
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
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const lastCaptionRef = useRef('');
  const liveReadyRef = useRef(false);
  const interruptResetTimerRef = useRef<number | null>(null);
  const commandRouterRef = useRef<NeuroVoiceCommandRouter | null>(null);
  const notchAdapterRef = useRef<WebInWindowNotchAdapter | null>(null);
  const handleParsedCommandRef = useRef<(cmd: ParsedVoiceCommand) => void>(() => undefined);

  const capabilities = useMemo(() => permissionMgr.detectCapabilities(), [permissionMgr]);

  const [snapshot, setSnapshot] = useState<LiveSessionSnapshot>(() => stateMgr.getSnapshot());
  const [overlayState, setOverlayState] = useState<OverlayState>(() => overlaySvc.getState());
  const [consentOpen, setConsentOpen] = useState(false);
  const [consentDefaultSource, setConsentDefaultSource] = useState<CaptureSourceKind>(() =>
    permissionMgr.getRecommendedSource(),
  );
  const [notchExpanded, setNotchExpanded] = useState(false);
  const [notchTab, setNotchTab] = useState<'live' | 'preview' | 'visuals' | 'history'>('live');
  const [notchPosition, setNotchPosition] = useState<NotchPositionOffset>({ x: 0, y: 0 });
  const [commandListening, setCommandListening] = useState(false);
  const [commandStatusDetail, setCommandStatusDetail] = useState('');
  const [latestSnapshotUrl, setLatestSnapshotUrl] = useState<string | null>(null);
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
  const stageMountKey =
    snapshot.replayingRecordId || loadedSavedSession
      ? `replay:${loadedSavedSession?.id || snapshot.replayingRecordId}:${loadedStepIdx}`
      : snapshot.isSharing && snapshot.activeAnnotations.length > 0 && latestSnapshotUrl
        ? 'active_snapshot'
        : 'none';

  useEffect(() => {
    const el = stageRef.current;
    if (!el) {
      setStageSize({ width: 0, height: 0 });
      return;
    }
    const measure = () => {
      const rect = el.getBoundingClientRect();
      setStageSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [stageMountKey]);

  // Re-bind active MediaStream to the hidden background video element AND optional compact preview video
  useEffect(() => {
    captureSvc.bindVideoElement(videoRef.current);
  }, [captureSvc, snapshot.isSharing, snapshot.replayingRecordId]);

  useEffect(() => {
    const el = previewVideoRef.current;
    if (!el) return;
    const stream = captureSvc.getStream();
    if (stream && snapshot.isSharing && notchExpanded && notchTab === 'preview') {
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      void el.play().catch(() => {});
    } else if (!stream) {
      el.srcObject = null;
    }
  }, [captureSvc, notchExpanded, notchTab, snapshot.isSharing]);

  // Instantiate modular notch host adapter (Web implementation today; swap for Windows IPC later)
  useEffect(() => {
    const adapter = new WebInWindowNotchAdapter({
      onExpand: setNotchExpanded,
      onPosition: setNotchPosition,
      onAnnotations: (anns) => stateMgr.setAnnotations(anns),
      onDiagram: (diag) => stateMgr.setDiagram(diag),
    });
    notchAdapterRef.current = adapter;
    return () => {
      adapter.dispose();
      notchAdapterRef.current = null;
    };
  }, [stateMgr]);

  // Keep modular notch adapter synced with authoritative session state
  useEffect(() => {
    notchAdapterRef.current?.syncState({
      agentState: snapshot.agentState,
      statusText: snapshot.statusDetail,
      micLevel: snapshot.micLevel,
      expanded: notchExpanded,
      position: notchPosition,
      connected: snapshot.connectionState === 'live',
      muted: snapshot.isMuted,
      paused: snapshot.isPaused,
    });
  }, [
    notchExpanded,
    notchPosition,
    snapshot.agentState,
    snapshot.connectionState,
    snapshot.isMuted,
    snapshot.isPaused,
    snapshot.micLevel,
    snapshot.statusDetail,
  ]);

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
      if (interruptResetTimerRef.current !== null) {
        window.clearTimeout(interruptResetTimerRef.current);
        interruptResetTimerRef.current = null;
      }
      commandRouterRef.current?.stop();
      setCommandListening(false);
      setCommandStatusDetail('');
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
      setLatestSnapshotUrl(null);
      setNotchExpanded(false);
      setNotchPosition({ x: 0, y: 0 });
      // Reset active screen indicator back to idle (keep granted/denied browser mic state accurate)
      setScreenPermission((prev) => (prev === 'granted' ? 'idle' : prev));
    },
    [captureSvc, interruptCtrl, overlaySvc, permissionMgr, stateMgr, syncEngine, visionEngine],
  );

  // Clean up tracks & sockets on unmount
  useEffect(() => {
    return () => {
      if (interruptResetTimerRef.current !== null) {
        window.clearTimeout(interruptResetTimerRef.current);
        interruptResetTimerRef.current = null;
      }
      commandRouterRef.current?.stop();
      visionEngine.stop();
      captureSvc.stop();
      voiceRef.current?.stop();
      overlaySvc.closeFloatingOverlay();
    };
  }, [captureSvc, overlaySvc, visionEngine]);

  // Handle server WebSocket messages with real 7-state agent transitions
  const handleServerMessage = useCallback(
    (msg: ServerToClientWsMessage) => {
      switch (msg.type) {
        case 'connected':
          stateMgr.setConnectionState('connecting', 'Starting live Gemini session…');
          stateMgr.setAgentState('THINKING', 'Starting live session…');
          break;
        case 'ready': {
          liveReadyRef.current = true;
          const cur = stateMgr.getSnapshot();
          stateMgr.setConnectionState(
            cur.isPaused ? 'paused' : 'live',
            'Screen context running in background',
          );
          stateMgr.setAgentState(
            cur.isPaused || cur.isMuted ? 'IDLE' : 'LISTENING',
            cur.isPaused
              ? 'Screen sharing paused'
              : cur.isMuted
                ? 'Microphone muted'
                : 'Listening for voice commands',
          );
          // Immediately capture & send one initial frame so AI sees the screen right away
          const first = visionEngine.captureNow(
            videoRef.current,
            stateMgr.getSnapshot().sourceKind,
          );
          if (first) {
            setLatestSnapshotUrl(first.previewDataUrl);
            voiceRef.current?.sendVideoFrame(first.base64Jpeg);
          }
          break;
        }
        case 'frame_ack':
          stateMgr.incrementFramesSent(msg.frameCount);
          break;
        case 'input_transcript':
          stateMgr.appendTranscript('user', msg.text, msg.epoch, msg.final);
          syncEngine.beginUserPrompt(msg.text, visionEngine.getLatestSnapshot()?.previewDataUrl);
          if (msg.final) {
            stateMgr.setAgentState('THINKING', 'Analyzing screen & question…');
          } else {
            stateMgr.setAgentState('LISTENING', 'Hearing you…');
          }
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
          if (!stateMgr.getSnapshot().isAiSpeaking) {
            stateMgr.setAgentState('WORKING', 'Preparing visual explanation…');
          }
          break;
        }
        case 'annotation_add':
          if (msg.annotation.epoch < interruptCtrl.getEpoch()) return;
          stateMgr.addAnnotation({ ...msg.annotation, active: true });
          stateMgr.setAgentState(
            stateMgr.getSnapshot().isAiSpeaking ? 'SPEAKING' : 'WORKING',
            msg.annotation.label ? `Highlighting: ${msg.annotation.label}` : 'Drawing screen highlight…',
          );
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
          stateMgr.setAgentState(
            stateMgr.getSnapshot().isAiSpeaking ? 'SPEAKING' : 'WORKING',
            `Showing ${msg.diagram.kind}: ${msg.diagram.title}`,
          );
          syncEngine.registerDiagram(msg.diagram);
          break;
        case 'confirmation_request':
          stateMgr.enqueueConfirmation(msg.prompt);
          stateMgr.setAgentState('WORKING', 'Waiting for your confirmation');
          break;
        case 'interrupted':
          interruptCtrl.interrupt('server_interrupt');
          syncEngine.abortActiveTurn();
          stateMgr.finalizeLastTranscript('assistant');
          stateMgr.setAgentState('INTERRUPTED', 'Interrupted — ready for next command');
          if (interruptResetTimerRef.current !== null) {
            window.clearTimeout(interruptResetTimerRef.current);
          }
          interruptResetTimerRef.current = window.setTimeout(() => {
            const cur = stateMgr.getSnapshot();
            if (cur.agentState === 'INTERRUPTED' && cur.connectionState === 'live') {
              stateMgr.setAgentState(
                cur.isPaused || cur.isMuted ? 'IDLE' : 'LISTENING',
                cur.isMuted ? 'Microphone muted' : 'Listening for voice commands',
              );
            }
          }, 1600);
          break;
        case 'turn_complete': {
          stateMgr.finalizeLastTranscript('assistant');
          const record = syncEngine.finalizeTurn(msg.epoch);
          if (record) {
            stateMgr.pushCompletedExplanation(record);
          }
          const cur = stateMgr.getSnapshot();
          if (!cur.isAiSpeaking && cur.connectionState === 'live') {
            stateMgr.setAgentState(
              cur.isPaused || cur.isMuted ? 'IDLE' : 'LISTENING',
              cur.isMuted ? 'Microphone muted' : 'Listening for voice commands',
            );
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
            stateMgr.setAgentState('IDLE', msg.reason || 'Live session ended');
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

  // Keep live language & voice command router synced without reconnecting
  useEffect(() => {
    commandRouterRef.current?.setLanguage(language);
    if (liveReadyRef.current && stateMgr.getSnapshot().isSharing) {
      voiceRef.current?.sendContextUpdate({ language });
    }
  }, [language, stateMgr]);

  // Wire genuine SpeechRecognition command router once (only starts after explicit user session start + mic grant)
  useEffect(() => {
    const router = new NeuroVoiceCommandRouter({
      onInterim: (text) => stateMgr.setInterimVoiceText(text),
      onCommand: (cmd) => handleParsedCommandRef.current(cmd),
      onStatusChange: (listening, detail) => {
        setCommandListening(listening);
        if (detail) setCommandStatusDetail(detail);
      },
      getLastAssistantText: () => lastCaptionRef.current,
      shouldIgnoreSelfEcho: () => stateMgr.getSnapshot().isAiSpeaking,
    });
    commandRouterRef.current = router;
    return () => {
      router.stop();
      commandRouterRef.current = null;
    };
  }, [stateMgr]);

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
          setLatestSnapshotUrl(frame.previewDataUrl);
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

      // Activate genuine voice command listener alongside the permitted mic stream
      if (micActive) {
        commandRouterRef.current?.start(opts.language);
      }
      setNotchExpanded(false); // Start in compact floating notch mode — hide large preview by default
    } catch (connErr) {
      const msg =
        connErr instanceof Error ? connErr.message : 'Unable to start live WebSocket session.';
      console.warn('[CONAN NEURO live session start]', msg);
      commandRouterRef.current?.stop();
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
    if (next) {
      commandRouterRef.current?.stop();
    } else if (stateMgr.getSnapshot().isSharing && voiceRef.current?.hasLiveMic()) {
      commandRouterRef.current?.start(language);
    }
  };

  const handleInterrupt = useCallback(() => {
    interruptCtrl.interrupt('user_barge_in');
    syncEngine.abortActiveTurn();
    voiceRef.current?.sendInterrupt();
    stateMgr.finalizeLastTranscript('assistant');
    stateMgr.setAgentState('INTERRUPTED', 'Interrupted — ready for your next command');
    stateMgr.appendTranscript(
      'system',
      'Interrupted — listening for your next instruction.',
      interruptCtrl.getEpoch(),
      true,
    );
    if (interruptResetTimerRef.current !== null) {
      window.clearTimeout(interruptResetTimerRef.current);
    }
    interruptResetTimerRef.current = window.setTimeout(() => {
      const cur = stateMgr.getSnapshot();
      if (cur.agentState === 'INTERRUPTED' && cur.connectionState === 'live') {
        stateMgr.setAgentState(
          cur.isPaused || cur.isMuted ? 'IDLE' : 'LISTENING',
          cur.isMuted ? 'Microphone muted' : 'Listening for voice commands',
        );
      }
    }, 1600);
  }, [interruptCtrl, stateMgr, syncEngine]);

  const dispatchCommandToAi = useCallback(
    (rawText: string, preParsed?: ParsedVoiceCommand) => {
      const clean = rawText.trim();
      if (!clean) return;

      const parsed =
        preParsed ??
        parseVoiceCommand(clean, {
          lastAssistantText: lastCaptionRef.current,
          decisionEngine: intelligence.decisionEngine,
        });

      if (parsed?.intent === 'stop_session') {
        stopSession('Stopped by voice command');
        return;
      }

      if (parsed?.intent === 'stop_speech') {
        handleInterrupt();
        return;
      }

      const cur = stateMgr.getSnapshot();
      const shouldCapture = parsed ? parsed.shouldCaptureFreshFrame : cur.isSharing;
      let freshFrame = null;
      if (shouldCapture && cur.isSharing) {
        freshFrame = visionEngine.captureNow(videoRef.current, cur.sourceKind);
        if (freshFrame) {
          setLatestSnapshotUrl(freshFrame.previewDataUrl);
          if (liveReadyRef.current) {
            const transition = intelligence.decisionEngine.assessScreenTransition(freshFrame.diffScore);
            voiceRef.current?.sendVideoFrame(freshFrame.base64Jpeg, transition.majorTabOrWindowSwitch);
          }
        }
      }

      const commandPrompt = parsed ? parsed.enrichedPrompt : clean;
      const dispatched = intelligence.prepareInstruction(commandPrompt, {
        hasActiveScreen: cur.isSharing,
        isAiSpeaking: cur.isAiSpeaking,
      });

      const ev = interruptCtrl.steer(clean);
      syncEngine.abortActiveTurn();
      syncEngine.beginUserPrompt(clean, freshFrame?.previewDataUrl);
      stateMgr.finalizeLastTranscript('assistant');
      stateMgr.setLastCommandLabel(parsed?.actionLabel || 'Ask');
      stateMgr.setAgentState('THINKING', `Processing: ${parsed?.actionLabel || 'command'}…`);
      stateMgr.appendTranscript('user', clean, ev.epoch, true);
      if (dispatched.decision.shouldClearOldAnnotations || parsed?.intent === 'highlight') {
        stateMgr.clearAnnotations('all');
      }

      if (cur.isAiSpeaking) {
        voiceRef.current?.sendInterrupt(dispatched.outboundPrompt);
      } else {
        voiceRef.current?.sendText(dispatched.outboundPrompt);
      }
    },
    [handleInterrupt, intelligence, interruptCtrl, stateMgr, stopSession, syncEngine, visionEngine],
  );

  handleParsedCommandRef.current = (cmd) => {
    dispatchCommandToAi(cmd.cleanedCommand, cmd);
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
    setNotchTab('visuals');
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
    setNotchTab('history');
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

  const isSessionActive =
    snapshot.isSharing ||
    snapshot.connectionState === 'connecting' ||
    snapshot.connectionState === 'reconnecting' ||
    snapshot.connectionState === 'live' ||
    snapshot.connectionState === 'paused';

  const activeConfirmPrompt = snapshot.pendingConfirmations[0] || null;
  const micPolicyBlocked =
    !capabilities.isSecureContext ||
    capabilities.micPolicyAllowed === false ||
    !capabilities.supportsMicrophone;

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-zinc-50 dark:bg-[#09090B]">
      {/* Hidden background capture element — keeps Chrome decoding live screen frames while large preview is hidden */}
      {isSessionActive && (
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          aria-hidden="true"
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (v.videoWidth > 0 && v.videoHeight > 0) {
              setVideoSize({ width: v.videoWidth, height: v.videoHeight });
            }
          }}
          className="pointer-events-none fixed -left-[9999px] top-0 h-[180px] w-[320px] opacity-0"
        />
      )}

      {/* Compact Floating CONAN NEURO Notch (active once screen/camera sharing starts) */}
      {isSessionActive && !replayingRecord && (
        <ConanFloatingNotch
          snapshot={snapshot}
          overlayState={overlayState}
          hasLiveMic={Boolean(voiceRef.current?.hasLiveMic())}
          micPermissionBlocked={micPolicyBlocked}
          commandListening={commandListening}
          commandStatusDetail={commandStatusDetail}
          previewVideoRef={previewVideoRef}
          videoSize={videoSize}
          savedSessions={savedSessions}
          privacyPrefs={privacyPrefs}
          loadedSavedSession={loadedSavedSession}
          loadedStepIdx={loadedStepIdx}
          expanded={notchExpanded}
          activeTab={notchTab}
          position={notchPosition}
          onExpandedChange={setNotchExpanded}
          onTabChange={setNotchTab}
          onPositionChange={setNotchPosition}
          onTogglePause={handleTogglePause}
          onToggleMute={handleToggleMute}
          onRequestMic={() => void handleRequestMicOnly()}
          onInterrupt={handleInterrupt}
          onStop={() => stopSession('Stopped from floating notch')}
          onToggleOverlayVisible={handleToggleOverlayVisible}
          onTogglePiP={() => void handleToggleFloatingOverlay()}
          onClearAnnotations={() => stateMgr.clearAnnotations('all')}
          onDismissDiagram={() => stateMgr.setDiagram(null)}
          onSendCommand={(text) => dispatchCommandToAi(text)}
          onReplayRecord={handleReplayRecord}
          onOpenSavedSession={handleOpenSavedSession}
          onStepSavedSession={handleStepSavedSession}
          onDeleteSavedSession={handleDeleteSavedSession}
          onClearAllSavedSessions={handleClearAllSavedSessions}
          onUpdatePrivacy={handleUpdatePrivacy}
        />
      )}

      {/* Main Content Area: Replay view, Calm Active Visual Stage (no giant screen preview!), or Launch Screen */}
      {replayingRecord ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-2.5 dark:border-zinc-800 dark:bg-[#0D0D10]">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400">
              <History className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Replaying: {replayingRecord.title}</span>
            </span>
            <button
              type="button"
              onClick={() => stateMgr.exitReplay()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Back to Live
            </button>
          </div>
          <div
            ref={stageRef}
            className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-zinc-950 p-4"
          >
            {replayingRecord.framePreviewDataUrl ? (
              <img
                src={replayingRecord.framePreviewDataUrl}
                alt={`Snapshot from ${replayingRecord.title}`}
                className="h-full w-full object-contain"
              />
            ) : (
              <p className="max-w-md text-center text-sm text-zinc-300">
                No snapshot saved for this turn. Open Visuals in the notch to inspect annotations.
              </p>
            )}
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
          </div>
        </div>
      ) : isSessionActive ? (
        /* Quiet, spacious canvas underneath the Floating Notch — only surfaces real AI visual outputs */
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-6 pt-24 pb-10">
          {snapshot.activeDiagram || (snapshot.activeAnnotations.length > 0 && latestSnapshotUrl) ? (
            <div className="w-full max-w-4xl space-y-5">
              {snapshot.activeDiagram && (
                <LiveDiagramCard
                  diagram={snapshot.activeDiagram}
                  onDismiss={() => stateMgr.setDiagram(null)}
                />
              )}
              {snapshot.activeAnnotations.length > 0 && latestSnapshotUrl && (
                <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-950 dark:border-zinc-800">
                  <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-950 px-3.5 py-2 text-[11px] text-zinc-300">
                    <span>
                      Highlighted screen region · {snapshot.activeAnnotations.length} mark
                      {snapshot.activeAnnotations.length === 1 ? '' : 's'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setNotchExpanded(true);
                          setNotchTab('preview');
                        }}
                        className="font-medium text-blue-400 hover:underline"
                      >
                        Open live preview
                      </button>
                      <button
                        type="button"
                        onClick={() => stateMgr.clearAnnotations('all')}
                        className="text-zinc-400 hover:text-zinc-100"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div ref={stageRef} className="relative aspect-video w-full">
                    <img
                      src={latestSnapshotUrl}
                      alt="Highlighted shared screen region"
                      className="h-full w-full object-contain"
                    />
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
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="max-w-md space-y-4 text-center">
              <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                {snapshot.isPaused
                  ? 'Screen sharing paused — resume anytime from the floating notch.'
                  : snapshot.sourceKind === 'screen'
                    ? 'Watching your shared screen in the background.'
                    : 'Live camera active in the background.'}
              </p>
              <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                The large preview stays hidden so you can focus. Speak a command such as “CONAN,
                explain this” or “CONAN, create a diagram”, or open the optional preview inside the
                floating notch.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setNotchExpanded(true);
                    setNotchTab('live');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
                >
                  Open Notch Panel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNotchExpanded(true);
                    setNotchTab('preview');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Show Preview
                </button>
              </div>
              <p className="pt-2 text-[11px] text-zinc-400">
                In-window browser notch · Always-on-top desktop overlay planned for native Windows
                app.
              </p>
            </div>
          )}
        </div>
      ) : (
        /* Clean Dark Graphite Launch & Permission Status Surface (unchanged pre-share experience) */
        <div className="flex h-full w-full flex-col items-center justify-center overflow-y-auto bg-zinc-50 px-6 py-10 text-center dark:bg-[#0B0C10]">
          <div className="max-w-lg space-y-6">
            <div>
              <p className="text-xs font-medium tracking-[0.12em] text-blue-600 uppercase dark:text-blue-400">
                CONAN NEURO
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-100 [text-wrap:balance]">
                Share your screen. Float the notch. Speak naturally.
              </h2>
              <p className="mt-2.5 text-sm text-zinc-600 dark:text-zinc-400">
                After you grant permission, the large screen preview hides automatically and
                switches to a compact floating notch with live voice commands and synced visuals.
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
                    Chrome blocks microphone, camera, and screen sharing unless served over HTTPS or
                    localhost.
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
                This browser context doesn’t support desktop screen sharing — Live Camera lets you
                point at notebooks, textbooks, or another screen with the same voice and notch
                controls.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] text-zinc-500 dark:text-zinc-400">
              <span>Explicit click required before capture</span>
              <span>Compact in-window floating notch</span>
              <span>No raw video saved</span>
            </div>
          </div>
        </div>
      )}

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
