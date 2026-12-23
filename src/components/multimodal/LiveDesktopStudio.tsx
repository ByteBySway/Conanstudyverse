import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Command,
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
import {
  RealtimeVoiceEngine,
  type NeuroPerformanceProfile,
} from '../../lib/multimodal/RealtimeVoiceEngine';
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
  LivePlanExecution,
  MediaPermissionState,
  NeuroOperationMode,
  OverlayState,
  ServerToClientWsMessage,
} from '../../lib/multimodal/types';
import { AnnotationOverlayCanvas } from './AnnotationOverlayCanvas';
import {
  ConanFloatingNotch,
  FREEFALL_MODES,
  LivePlanFeedCard,
  type NotchTab,
} from './ConanFloatingNotch';
import { LiveConsentModal } from './LiveConsentModal';
import { LiveDiagramCard } from './LiveDiagramCard';
import { NeuroLiveCommandPalette } from './NeuroLiveCommandPalette';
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
  const escResetTimerRef = useRef<number | null>(null);
  const commandRouterRef = useRef<NeuroVoiceCommandRouter | null>(null);
  const notchAdapterRef = useRef<WebInWindowNotchAdapter | null>(null);
  const handleParsedCommandRef = useRef<(cmd: ParsedVoiceCommand) => void>(() => undefined);
  const transportModeRef = useRef<'ws' | 'http'>('ws');
  const httpAbortRef = useRef<AbortController | null>(null);
  const httpAudioRef = useRef<HTMLAudioElement | null>(null);
  const httpFallbackNotifiedRef = useRef(false);

  const capabilities = useMemo(() => permissionMgr.detectCapabilities(), [permissionMgr]);

  const [snapshot, setSnapshot] = useState<LiveSessionSnapshot>(() => stateMgr.getSnapshot());
  const [overlayState, setOverlayState] = useState<OverlayState>(() => overlaySvc.getState());
  const [consentOpen, setConsentOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [consentDefaultSource, setConsentDefaultSource] = useState<CaptureSourceKind>(() =>
    permissionMgr.getRecommendedSource(),
  );
  const [notchExpanded, setNotchExpanded] = useState(false);
  const [notchTab, setNotchTab] = useState<NotchTab>('live');
  const [notchPosition, setNotchPosition] = useState<NotchPositionOffset>({ x: 0, y: 0 });
  const [commandListening, setCommandListening] = useState(false);
  const [commandStatusDetail, setCommandStatusDetail] = useState('');
  const [transportMode, setTransportMode] = useState<'ws' | 'http'>('ws');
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

  const stopHttpPlayback = useCallback(() => {
    if (httpAbortRef.current) {
      httpAbortRef.current.abort();
      httpAbortRef.current = null;
    }
    if (httpAudioRef.current) {
      try {
        httpAudioRef.current.pause();
        httpAudioRef.current.src = '';
      } catch {
        // ignore
      }
      httpAudioRef.current = null;
      stateMgr.setAiSpeaking(false);
    }
  }, [stateMgr]);

  const stopSession = useCallback(
    (reason = 'Stopped by user') => {
      liveReadyRef.current = false;
      httpFallbackNotifiedRef.current = false;
      transportModeRef.current = 'ws';
      setTransportMode('ws');
      stopHttpPlayback();
      if (interruptResetTimerRef.current !== null) {
        window.clearTimeout(interruptResetTimerRef.current);
        interruptResetTimerRef.current = null;
      }
      if (escResetTimerRef.current !== null) {
        window.clearTimeout(escResetTimerRef.current);
        escResetTimerRef.current = null;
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
      setPaletteOpen(false);
      setNotchPosition({ x: 0, y: 0 });
      // Reset active screen indicator back to idle (keep granted/denied browser mic state accurate)
      setScreenPermission((prev) => (prev === 'granted' ? 'idle' : prev));
    },
    [captureSvc, interruptCtrl, overlaySvc, permissionMgr, stateMgr, stopHttpPlayback, syncEngine, visionEngine],
  );

  // Clean up tracks & sockets on unmount
  useEffect(() => {
    return () => {
      if (interruptResetTimerRef.current !== null) {
        window.clearTimeout(interruptResetTimerRef.current);
        interruptResetTimerRef.current = null;
      }
      if (escResetTimerRef.current !== null) {
        window.clearTimeout(escResetTimerRef.current);
        escResetTimerRef.current = null;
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
          httpFallbackNotifiedRef.current = false;
          transportModeRef.current = 'ws';
          setTransportMode('ws');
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
            voiceRef.current?.sendVideoFrame(
              first.base64Jpeg,
              false,
              true,
              first.vectorMeta?.hashKey,
            );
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
          stateMgr.advanceActivePlanStep();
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
          stateMgr.advanceActivePlanStep();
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
          stateMgr.completeActivePlan();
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
          if (transportModeRef.current === 'ws') {
            stateMgr.setConnectionState('reconnecting', detail || 'Reconnecting…');
          }
        } else if (wsState === 'closed' && stateMgr.getSnapshot().isSharing) {
          liveReadyRef.current = false;
          transportModeRef.current = 'http';
          setTransportMode('http');
          const cur = stateMgr.getSnapshot();
          stateMgr.setConnectionState(
            cur.isPaused ? 'paused' : 'live',
            'HTTP Live Bridge active — commands & screen vision ready',
          );
          if (!cur.isAiSpeaking) {
            stateMgr.setAgentState(
              cur.isPaused || cur.isMuted ? 'IDLE' : 'LISTENING',
              'HTTP Live Bridge active — ask by voice or text',
            );
          }
          if (!httpFallbackNotifiedRef.current) {
            httpFallbackNotifiedRef.current = true;
            stateMgr.appendTranscript(
              'system',
              'Switched to HTTP Live Bridge because the WebSocket stream was unavailable. Commands, screen vision, annotations, and voice replies stay active.',
              interruptCtrl.getEpoch(),
              true,
            );
          }
        }
      },
      onMicLevel: (level) => stateMgr.setMicLevel(level),
      onSpeakingChange: (speaking) => stateMgr.setAiSpeaking(speaking),
      onLatencySample: (latencyMs) => stateMgr.recordLatencyMs(latencyMs),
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
    const activeProfile = stateMgr.getSnapshot().performanceProfile;
    voiceRef.current?.setPerformanceProfile(activeProfile);
    visionEngine.setPerformanceProfile(activeProfile);
    voiceRef.current?.prewarmOutputAudio();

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
            voiceRef.current?.sendVideoFrame(
              frame.base64Jpeg,
              transition.majorTabOrWindowSwitch,
              transition.majorTabOrWindowSwitch,
              frame.vectorMeta?.hashKey,
            );
          }
        },
        () =>
          !liveReadyRef.current ||
          captureSvc.isPaused() ||
          Boolean(stateMgr.getSnapshot().replayingRecordId),
        (telemetry) => stateMgr.setVectorStats(telemetry),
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

  const handleTogglePause = useCallback(() => {
    const next = !stateMgr.getSnapshot().isPaused;
    captureSvc.setPaused(next);
    stateMgr.setPaused(next);
  }, [captureSvc, stateMgr]);

  const handleToggleMute = useCallback(() => {
    const next = !stateMgr.getSnapshot().isMuted;
    voiceRef.current?.setMicMuted(next);
    stateMgr.setMuted(next);
    if (next) {
      commandRouterRef.current?.stop();
    } else if (stateMgr.getSnapshot().isSharing && voiceRef.current?.hasLiveMic()) {
      commandRouterRef.current?.start(language);
    }
  }, [language, stateMgr]);

  const handleInterrupt = useCallback(() => {
    stopHttpPlayback();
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
  }, [interruptCtrl, stateMgr, stopHttpPlayback, syncEngine]);

  const handleReconnectWs = useCallback(() => {
    httpFallbackNotifiedRef.current = false;
    transportModeRef.current = 'ws';
    setTransportMode('ws');
    stateMgr.setConnectionState('connecting', 'Reconnecting live WebSocket…');
    voiceRef.current?.reconnectSocket();
  }, [stateMgr]);

  const handleModeChange = useCallback(
    (nextMode: NeuroOperationMode) => {
      stateMgr.setOperationMode(nextMode);
      if (stateMgr.getSnapshot().isSharing) {
        const label =
          nextMode === 'dry_run'
            ? 'Dry-Run mode active — future commands preview steps for approval before running.'
            : nextMode === 'guide'
              ? 'Guide mode active — step-by-step highlights and calm explanations.'
              : 'Live mode active — full-duplex voice and background vision.';
        stateMgr.appendTranscript('system', label, interruptCtrl.getEpoch(), true);
      }
    },
    [interruptCtrl, stateMgr],
  );

  const handlePerformanceProfileChange = useCallback(
    (profile: NeuroPerformanceProfile) => {
      stateMgr.setPerformanceProfile(profile);
      voiceRef.current?.setPerformanceProfile(profile);
      visionEngine.setPerformanceProfile(profile);
      if (stateMgr.getSnapshot().isSharing) {
        const label =
          profile === 'turbo'
            ? 'Turbo profile active — 20ms AudioWorklet chunks, silence gate, and fast adaptive vision.'
            : profile === 'balanced'
              ? 'Balanced profile active — smooth voice responsiveness and crisp screen sampling.'
              : 'Detail profile active — high-resolution text/code frames and continuous mic stream.';
        stateMgr.appendTranscript('system', label, interruptCtrl.getEpoch(), true);
      }
    },
    [interruptCtrl, stateMgr, visionEngine],
  );

  // Freefall signature keyboard shortcuts: Ctrl/Cmd+K command palette, Esc interrupt, Esc×2 hard stop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }
      if (e.key === 'Escape' && !consentOpen && !paletteOpen) {
        const cur = stateMgr.getSnapshot();
        const active =
          cur.isSharing ||
          cur.connectionState === 'connecting' ||
          cur.connectionState === 'reconnecting' ||
          cur.connectionState === 'live' ||
          cur.connectionState === 'paused';
        if (!active || cur.pendingConfirmations.length > 0) return;

        if (cur.escArmCount === 1) {
          if (escResetTimerRef.current !== null) {
            window.clearTimeout(escResetTimerRef.current);
            escResetTimerRef.current = null;
          }
          stopSession('Stopped via double Escape shortcut');
          return;
        }

        handleInterrupt();
        stateMgr.setEscArmCount(1);
        if (escResetTimerRef.current !== null) {
          window.clearTimeout(escResetTimerRef.current);
        }
        escResetTimerRef.current = window.setTimeout(() => {
          escResetTimerRef.current = null;
          stateMgr.setEscArmCount(0);
        }, 1200);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [consentOpen, handleInterrupt, paletteOpen, stateMgr, stopSession]);

  const sendHttpLiveCommand = useCallback(
    async (
      plan: LivePlanExecution,
      epoch: number,
      freshBase64?: string,
      freshPreviewUrl?: string,
    ) => {
      stopHttpPlayback();
      const controller = new AbortController();
      httpAbortRef.current = controller;

      const cur = stateMgr.getSnapshot();
      transportModeRef.current = 'http';
      setTransportMode('http');
      if (cur.connectionState !== 'live' && cur.connectionState !== 'paused') {
        stateMgr.setConnectionState(
          cur.isPaused ? 'paused' : 'live',
          'HTTP Live Bridge active — analyzing screen…',
        );
      }

      const fallbackSnap = freshBase64
        ? freshBase64
        : freshPreviewUrl || latestSnapshotUrl || visionEngine.getLatestSnapshot()?.previewDataUrl || '';

      const history = cur.transcript
        .filter((t) => (t.role === 'user' || t.role === 'assistant') && t.text.trim())
        .slice(-6)
        .map((t) => ({ role: t.role, text: t.text }));

      try {
        const resp = await fetch('/api/neuro/live-command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            prompt: plan.outboundPrompt,
            language,
            sourceKind: cur.sourceKind,
            imageBase64: fallbackSnap,
            history,
          }),
        });
        const data = (await resp.json()) as {
          ok?: boolean;
          reply?: string;
          annotations?: Array<{
            id: string;
            type: 'arrow' | 'circle' | 'rect' | 'highlight' | 'pointer' | 'callout' | 'step_marker';
            stepNumber?: number;
            x: number;
            y: number;
            x2?: number;
            y2?: number;
            w?: number;
            h?: number;
            label?: string;
            color: 'blue' | 'violet' | 'emerald' | 'sky' | 'amber' | 'rose';
            durationMs: number;
            createdAt: number;
          }>;
          diagram?: {
            id: string;
            kind: 'flowchart' | 'equation' | 'graph' | 'concept';
            title: string;
            summary: string;
            latex?: string;
            items?: string[];
            points?: Array<{ label: string; value: number }>;
            createdAt: number;
          } | null;
          latencyMs?: number;
          error?: string;
        };

        if (controller.signal.aborted || epoch !== interruptCtrl.getEpoch()) return;

        if (!resp.ok || !data.ok) {
          throw new Error(data.error || `Request failed (${resp.status}).`);
        }

        if (typeof data.latencyMs === 'number' && data.latencyMs > 0) {
          stateMgr.recordLatencyMs(data.latencyMs);
        }

        if (Array.isArray(data.annotations)) {
          for (const ann of data.annotations) {
            const fullAnn = { ...ann, epoch, active: true };
            stateMgr.addAnnotation(fullAnn);
            syncEngine.registerAnnotation(fullAnn);
            stateMgr.advanceActivePlanStep();
          }
        }

        if (data.diagram) {
          const fullDiag = { ...data.diagram, epoch };
          stateMgr.setDiagram(fullDiag);
          syncEngine.registerDiagram(fullDiag);
          stateMgr.advanceActivePlanStep();
        }

        const replyText = (data.reply || '').trim();
        if (replyText) {
          lastCaptionRef.current = replyText;
          stateMgr.appendTranscript('assistant', replyText, epoch, true);
          syncEngine.registerAssistantText(replyText);
        }

        stateMgr.completeActivePlan();
        const record = syncEngine.finalizeTurn(epoch);
        if (record) {
          stateMgr.pushCompletedExplanation(record);
        }

        const latest = stateMgr.getSnapshot();
        stateMgr.setAgentState(
          latest.isPaused || latest.isMuted ? 'IDLE' : 'LISTENING',
          'HTTP Live Bridge ready',
        );

        // Non-blocking Gemini neural voice synthesis for HTTP Live Bridge
        if (replyText && !controller.signal.aborted) {
          void fetch('/api/conan/learn/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              text: replyText.slice(0, 800),
              language: language === 'hi-IN' ? 'hindi' : language === 'en-IN' ? 'english' : 'hinglish',
              voiceSource: 'studio_ai',
              liveVoiceId: voiceId,
              fastMode: true,
            }),
          })
            .then(async (ttsResp) => {
              if (!ttsResp.ok || controller.signal.aborted || epoch !== interruptCtrl.getEpoch()) return;
              const ttsJson = (await ttsResp.json()) as {
                audioBase64?: string;
                mimeType?: string;
              };
              if (!ttsJson.audioBase64 || controller.signal.aborted) return;
              const audio = new Audio(
                `data:${ttsJson.mimeType || 'audio/wav'};base64,${ttsJson.audioBase64}`,
              );
              httpAudioRef.current = audio;
              stateMgr.setAiSpeaking(true);
              audio.onended = () => {
                if (httpAudioRef.current === audio) httpAudioRef.current = null;
                stateMgr.setAiSpeaking(false);
              };
              audio.onerror = () => {
                if (httpAudioRef.current === audio) httpAudioRef.current = null;
                stateMgr.setAiSpeaking(false);
              };
              await audio.play().catch(() => {
                stateMgr.setAiSpeaking(false);
              });
            })
            .catch(() => {
              // Silent fallback — reply text & annotations are already displayed
            });
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const msg = err instanceof Error ? err.message : 'Unable to complete command.';
        stateMgr.cancelActivePlan();
        stateMgr.appendTranscript('system', msg, epoch, true);
        const latest = stateMgr.getSnapshot();
        stateMgr.setAgentState(
          latest.isPaused || latest.isMuted ? 'IDLE' : 'LISTENING',
          msg,
        );
      }
    },
    [
      interruptCtrl,
      language,
      latestSnapshotUrl,
      stateMgr,
      stopHttpPlayback,
      syncEngine,
      visionEngine,
      voiceId,
    ],
  );

  const executeLivePlan = useCallback(
    (plan: LivePlanExecution) => {
      const cur = stateMgr.getSnapshot();
      let freshFrame = null;
      if (plan.hasFreshFrame && cur.isSharing) {
        freshFrame = visionEngine.captureNow(videoRef.current, cur.sourceKind);
        if (freshFrame) {
          setLatestSnapshotUrl(freshFrame.previewDataUrl);
          if (liveReadyRef.current && voiceRef.current?.isSocketOpen()) {
            const transition = intelligence.decisionEngine.assessScreenTransition(freshFrame.diffScore);
            voiceRef.current.sendVideoFrame(
              freshFrame.base64Jpeg,
              transition.majorTabOrWindowSwitch,
              true,
              freshFrame.vectorMeta?.hashKey,
            );
          }
        }
      }

      const ev = interruptCtrl.steer(plan.rawCommand);
      syncEngine.abortActiveTurn();
      syncEngine.beginUserPrompt(plan.rawCommand, freshFrame?.previewDataUrl);
      stateMgr.finalizeLastTranscript('assistant');
      stateMgr.setLastCommandLabel(plan.intentLabel);
      stateMgr.setActivePlan({
        ...plan,
        awaitingApproval: false,
        startedAt: Date.now(),
        steps: plan.steps.map((s, idx) => ({
          ...s,
          status: idx === 0 ? 'active' : 'pending',
        })),
      });
      stateMgr.setAgentState('THINKING', `Processing: ${plan.intentLabel}…`);
      stateMgr.appendTranscript('user', plan.rawCommand, ev.epoch, true);

      // Prefer real-time WebSocket when actually open; otherwise immediately run HTTP Live Bridge!
      const wsReady = Boolean(liveReadyRef.current && voiceRef.current?.isSocketOpen());
      if (wsReady) {
        if (cur.isAiSpeaking) {
          voiceRef.current?.sendInterrupt(plan.outboundPrompt);
          return;
        }
        const sent = voiceRef.current?.sendText(plan.outboundPrompt);
        if (sent) return;
      }

      void sendHttpLiveCommand(
        plan,
        ev.epoch,
        freshFrame?.base64Jpeg,
        freshFrame?.previewDataUrl,
      );
    },
    [
      intelligence.decisionEngine,
      interruptCtrl,
      sendHttpLiveCommand,
      stateMgr,
      syncEngine,
      visionEngine,
    ],
  );

  const handleApprovePendingPlan = useCallback(() => {
    const plan = stateMgr.getSnapshot().activePlan;
    if (!plan || !plan.awaitingApproval) return;
    executeLivePlan(plan);
  }, [executeLivePlan, stateMgr]);

  const handleCancelPendingPlan = useCallback(() => {
    stateMgr.cancelActivePlan();
    const cur = stateMgr.getSnapshot();
    if (cur.connectionState === 'live') {
      stateMgr.setAgentState(
        cur.isPaused || cur.isMuted ? 'IDLE' : 'LISTENING',
        'Dry-Run plan discarded',
      );
    }
  }, [stateMgr]);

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
        stateMgr.incrementInstantActions();
        stopSession('Stopped by voice command');
        return;
      }

      if (parsed?.intent === 'stop_speech') {
        stateMgr.incrementInstantActions();
        handleInterrupt();
        return;
      }

      if (parsed?.intent === 'mode_dry_run') {
        stateMgr.incrementInstantActions();
        handleModeChange('dry_run');
        return;
      }

      if (parsed?.intent === 'mode_guide') {
        stateMgr.incrementInstantActions();
        handleModeChange('guide');
        return;
      }

      if (parsed?.intent === 'mode_live') {
        stateMgr.incrementInstantActions();
        handleModeChange('live');
        return;
      }

      if (parsed?.intent === 'clear_annotations') {
        stateMgr.incrementInstantActions();
        stateMgr.clearAnnotations('all');
        stateMgr.setLastCommandLabel('Clear Marks');
        stateMgr.appendTranscript(
          'system',
          'Cleared screen annotations.',
          interruptCtrl.getEpoch(),
          true,
        );
        return;
      }

      if (parsed?.intent === 'pause_session') {
        stateMgr.incrementInstantActions();
        if (!stateMgr.getSnapshot().isPaused) {
          handleTogglePause();
        }
        stateMgr.setLastCommandLabel('Paused');
        return;
      }

      if (parsed?.intent === 'resume_session') {
        stateMgr.incrementInstantActions();
        if (stateMgr.getSnapshot().isPaused) {
          handleTogglePause();
        }
        stateMgr.setLastCommandLabel('Resumed');
        return;
      }

      if (parsed?.intent === 'mute_mic') {
        stateMgr.incrementInstantActions();
        if (!stateMgr.getSnapshot().isMuted) {
          handleToggleMute();
        }
        stateMgr.setLastCommandLabel('Mic Muted');
        return;
      }

      if (parsed?.intent === 'unmute_mic') {
        stateMgr.incrementInstantActions();
        if (stateMgr.getSnapshot().isMuted) {
          handleToggleMute();
        }
        stateMgr.setLastCommandLabel('Mic Live');
        return;
      }

      if (parsed?.intent === 'show_preview') {
        stateMgr.incrementInstantActions();
        setNotchExpanded(true);
        setNotchTab('preview');
        stateMgr.setLastCommandLabel('Preview Open');
        return;
      }

      if (parsed?.intent === 'hide_preview') {
        stateMgr.incrementInstantActions();
        setNotchExpanded(false);
        stateMgr.setLastCommandLabel('Preview Hidden');
        return;
      }

      const cur = stateMgr.getSnapshot();
      const modeDirective =
        cur.operationMode === 'guide'
          ? '\n[Guide mode: explain clearly step by step and highlight or draw arrows on visible elements without rushing.]'
          : '';
      const commandPrompt = `${parsed ? parsed.enrichedPrompt : clean}${modeDirective}`;
      const dispatched = intelligence.prepareInstruction(commandPrompt, {
        hasActiveScreen: cur.isSharing,
        isAiSpeaking: cur.isAiSpeaking,
      });

      const isDryRun =
        cur.operationMode === 'dry_run' && parsed?.intent !== 'repeat';

      const plan: LivePlanExecution = {
        id: dispatched.plan.id,
        goal: clean,
        rawCommand: clean,
        outboundPrompt: dispatched.outboundPrompt,
        intentLabel: parsed?.actionLabel || 'Ask',
        decisionReason: dispatched.decision.reason,
        confidence: dispatched.decision.confidence,
        visualKind: dispatched.plan.visualKind,
        mode: cur.operationMode,
        awaitingApproval: isDryRun,
        requiresConfirmation: dispatched.decision.requiresConfirmation,
        hasFreshFrame: parsed ? parsed.shouldCaptureFreshFrame : cur.isSharing,
        steps: dispatched.plan.steps.map((s, idx) => ({
          stepNumber: s.stepNumber,
          title: s.title,
          voiceDirective: s.voiceDirective,
          status: isDryRun ? 'preview' : idx === 0 ? 'active' : 'pending',
        })),
        createdAt: dispatched.plan.createdAt,
      };

      if (dispatched.decision.shouldClearOldAnnotations || parsed?.intent === 'highlight') {
        if (!isDryRun) stateMgr.clearAnnotations('all');
      }

      // Freefall signature Dry-Run mode: preview every planned step BEFORE running live
      if (isDryRun) {
        stateMgr.setActivePlan(plan);
        stateMgr.setLastCommandLabel(`Preview · ${plan.intentLabel}`);
        stateMgr.setAgentState('IDLE', 'Dry-Run plan ready — approve to run');
        return;
      }

      executeLivePlan(plan);
    },
    [
      executeLivePlan,
      handleInterrupt,
      handleModeChange,
      handleToggleMute,
      handleTogglePause,
      intelligence,
      interruptCtrl,
      stateMgr,
      stopSession,
    ],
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
    setNotchTab('system');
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

      {/* Compact Floating Freefall-Inspired CONAN NEURO Companion Bar */}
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
          onModeChange={handleModeChange}
          onPerformanceProfileChange={handlePerformanceProfileChange}
          onOpenPalette={() => setPaletteOpen(true)}
          transportMode={transportMode}
          onReconnect={handleReconnectWs}
          onTogglePause={handleTogglePause}
          onToggleMute={handleToggleMute}
          onRequestMic={() => void handleRequestMicOnly()}
          onInterrupt={handleInterrupt}
          onStop={() => stopSession('Stopped from companion bar')}
          onToggleOverlayVisible={handleToggleOverlayVisible}
          onTogglePiP={() => void handleToggleFloatingOverlay()}
          onClearAnnotations={() => stateMgr.clearAnnotations('all')}
          onDismissDiagram={() => stateMgr.setDiagram(null)}
          onSendCommand={(text) => dispatchCommandToAi(text)}
          onApprovePlan={handleApprovePendingPlan}
          onCancelPlan={handleCancelPendingPlan}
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
        /* Quiet, spacious canvas underneath the Companion Bar — surfaces real plans, diagrams & highlighted regions */
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-6 pt-24 pb-10">
          {snapshot.activePlan ||
          snapshot.activeDiagram ||
          (snapshot.activeAnnotations.length > 0 && latestSnapshotUrl) ? (
            <div className="w-full max-w-4xl space-y-5">
              {snapshot.activePlan && (
                <LivePlanFeedCard
                  plan={snapshot.activePlan}
                  onApprove={handleApprovePendingPlan}
                  onCancel={handleCancelPendingPlan}
                />
              )}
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
                    <div className="flex items-center gap-3">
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
            <div className="max-w-xl space-y-5 text-center">
              <div className="space-y-2">
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {snapshot.operationMode === 'dry_run'
                    ? 'Dry-Run Mode'
                    : snapshot.operationMode === 'guide'
                      ? 'Guide Mode'
                      : 'Live Mode'}{' '}
                  ·{' '}
                  {snapshot.isPaused
                    ? 'Paused'
                    : snapshot.sourceKind === 'screen'
                      ? 'Background screen vision active'
                      : 'Live camera active'}
                </p>
                <h2 className="text-xl font-semibold tracking-tight text-zinc-900 sm:text-2xl dark:text-zinc-100 [text-wrap:balance]">
                  {snapshot.operationMode === 'dry_run'
                    ? 'Speak or type a goal to preview the plan first.'
                    : 'Ready when you are — speak or pick an action.'}
                </h2>
                <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  The screen preview stays tucked inside the companion bar so your workspace stays
                  uncluttered. Say “CONAN, explain this” or press Ctrl+K for commands.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                {[
                  { label: 'Explain', cmd: 'Explain this' },
                  { label: 'Solve', cmd: 'Solve this question' },
                  { label: 'Summarize', cmd: 'Summarize this page' },
                  { label: 'Highlight', cmd: 'Highlight the important section' },
                  { label: 'Diagram', cmd: 'Create a diagram' },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => dispatchCommandToAi(item.cmd)}
                    className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 transition-colors hover:border-blue-500/50 hover:text-blue-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-blue-500/50 dark:hover:text-blue-400"
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPaletteOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
                >
                  <Command className="h-3.5 w-3.5" />
                  Commands
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNotchExpanded(true);
                    setNotchTab('preview');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Show Preview
                </button>
              </div>

              <p className="pt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                Esc interrupt · Esc × 2 emergency stop · In-window browser companion
              </p>
            </div>
          )}
        </div>
      ) : (
        /* Freefall-Inspired 2-Column Onboarding & Pre-Flight Readiness Screen */
        <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-zinc-50 px-6 py-10 dark:bg-[#09090B]">
          <div className="grid w-full max-w-5xl items-stretch gap-8 lg:grid-cols-12">
            {/* Left Column: Core Pitch, Mode Selection & Primary CTAs */}
            <div className="flex flex-col justify-center space-y-6 lg:col-span-7">
              <div>
                <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                  CONAN NEURO · Live Companion
                </p>
                <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl dark:text-zinc-100 [text-wrap:balance]">
                  Talk to your screen. Plan safely. See every step.
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  A compact floating voice and vision companion inspired by Freefall. Choose how
                  CONAN operates before sharing your screen — explain gently in Guide, preview
                  every step in Dry-Run, or collaborate live in full-duplex voice.
                </p>
              </div>

              {/* Pre-launch Freefall Mode Selector */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Operating mode
                </p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {FREEFALL_MODES.map(({ id, label, shortDesc, icon: Icon }) => {
                    const active = snapshot.operationMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleModeChange(id)}
                        className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-600/6 text-zinc-900 dark:border-blue-500 dark:bg-blue-500/10 dark:text-zinc-100'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#0D0E13] dark:text-zinc-300 dark:hover:border-zinc-700'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                          <Icon
                            className={`h-3.5 w-3.5 ${
                              active ? 'text-blue-600 dark:text-blue-400' : 'text-zinc-400'
                            }`}
                          />
                          {label}
                        </span>
                        <span className="mt-1 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                          {shortDesc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {!capabilities.isSecureContext && (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-left text-xs text-rose-700 dark:text-rose-200">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">
                      Insecure context ({capabilities.protocol || 'HTTP'})
                    </p>
                    <p className="mt-0.5 text-[11px] opacity-90">
                      Chrome blocks microphone, camera, and screen sharing unless served over HTTPS
                      or localhost.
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

              {(snapshot.errorMessage || lastPermissionError) && (
                <div className="space-y-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-left text-xs text-rose-700 dark:text-rose-200">
                  <p className="font-semibold">
                    {lastPermissionError ? lastPermissionError.userMessage : snapshot.errorMessage}
                  </p>
                  {lastPermissionError && (
                    <>
                      <p className="text-[11px] opacity-90">{lastPermissionError.hint}</p>
                      <p className="font-mono-tabular text-[11px] opacity-75">
                        Browser error: {lastPermissionError.errorName}
                        {lastPermissionError.rawMessage
                          ? ` — ${lastPermissionError.rawMessage}`
                          : ''}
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

              <div className="flex flex-wrap items-center gap-3">
                {capabilities.supportsDisplayCapture && (
                  <button
                    type="button"
                    disabled={capabilities.displayCapturePolicyAllowed === false}
                    onClick={() => handleOpenConsent('screen')}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Monitor className="h-4 w-4" />
                    Start Live Screen
                    <ArrowRight className="h-4 w-4" />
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
                  point at notebooks, textbooks, or another screen with the same companion controls.
                </p>
              )}

              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Explicit permission click required · Esc twice stops instantly · No raw video saved
              </p>
            </div>

            {/* Right Column: Single-Elevation Pre-Flight Readiness & Split-Core Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#0C0D12] lg:col-span-5">
              <div className="space-y-5">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    System Pre-Flight
                  </h3>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    Live browser capability check before you share.
                  </p>
                </div>

                {/* Permission Readiness Rows */}
                <div className="divide-y divide-zinc-200 text-xs dark:divide-zinc-800">
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-zinc-600 dark:text-zinc-400">Secure context</span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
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
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-zinc-600 dark:text-zinc-400">Screen share</span>
                    <span
                      className={`font-medium ${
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
                              : 'text-zinc-900 dark:text-zinc-100'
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
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-zinc-600 dark:text-zinc-400">Microphone</span>
                    <span
                      className={`font-medium ${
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
                              : 'text-zinc-900 dark:text-zinc-100'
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
                    </span>
                  </div>
                </div>

                {/* Split-Core Pipeline Overview */}
                <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Split-Core Architecture
                  </p>
                  <ol className="mt-2.5 space-y-2 text-xs text-zinc-600 dark:text-zinc-400">
                    <li className="flex items-baseline gap-2.5">
                      <span className="font-mono-tabular text-[11px] text-zinc-400">01</span>
                      <span>Voice &amp; adaptive screen frames stay in background</span>
                    </li>
                    <li className="flex items-baseline gap-2.5">
                      <span className="font-mono-tabular text-[11px] text-zinc-400">02</span>
                      <span>Fast local Decision Core routes intent &amp; safety checks</span>
                    </li>
                    <li className="flex items-baseline gap-2.5">
                      <span className="font-mono-tabular text-[11px] text-zinc-400">03</span>
                      <span>Planner outputs step-by-step actions (previewable in Dry-Run)</span>
                    </li>
                    <li className="flex items-baseline gap-2.5">
                      <span className="font-mono-tabular text-[11px] text-zinc-400">04</span>
                      <span>Gliding pointer, highlights &amp; live voice respond in sync</span>
                    </li>
                  </ol>
                </div>
              </div>

              <div className="mt-6 space-y-1.5 border-t border-zinc-200 pt-4 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <p>
                  Shortcuts: <span className="font-mono-tabular">Esc</span> interrupt ·{' '}
                  <span className="font-mono-tabular">Esc×2</span> stop ·{' '}
                  <span className="font-mono-tabular">Ctrl+K</span> commands
                </p>
                <p>
                  Runs inside this browser tab today. Native Windows/macOS OS click/type control and
                  local BYOM models are planned for the desktop companion build.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Freefall-Inspired Keyboard Command Palette */}
      <NeuroLiveCommandPalette
        open={paletteOpen}
        isSessionActive={isSessionActive}
        isMuted={snapshot.isMuted}
        currentMode={snapshot.operationMode}
        onClose={() => setPaletteOpen(false)}
        onSelectMode={handleModeChange}
        onRunCommand={(cmd) => dispatchCommandToAi(cmd)}
        onTogglePreview={() => {
          setNotchExpanded(true);
          setNotchTab('preview');
        }}
        onToggleMute={handleToggleMute}
        onInterrupt={handleInterrupt}
        onClearMarks={() => stateMgr.clearAnnotations('all')}
        onStopSession={() => stopSession('Stopped from command palette')}
      />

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
