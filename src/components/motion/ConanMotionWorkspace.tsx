import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Download,
  Film,
  Loader2,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  deleteSavedMotionProject,
  fetchMotionQuota,
  fetchMotionVoices,
  loadSavedMotionProjects,
  requestMotionPlan,
  requestMotionSceneTts,
  requestRegenerateMotionScene,
  saveMotionProject,
} from '../../lib/motion/conanMotionClient';
import {
  base64ToAudioBlob,
  loadSavedVoiceQualityMode,
  loadSavedVoiceStylePresetId,
  pickBestBrowserVoice,
} from '../../lib/customVoiceStore';
import {
  drawMotionFrame,
  exportMotionToWebM,
  findSceneAtTime,
  getAspectDimensions,
} from '../../lib/motion/conanMotionEngine';
import { registerMascotReferenceImage } from '../../lib/motion/conanMascotRenderer';
import type {
  MotionAspectRatio,
  MotionCategoryPreference,
  MotionDurationPref,
  MotionProject,
  MotionQuotaInfo,
  MotionScene,
  MotionStylePreset,
  MotionVoicePersona,
  MotionVoiceSettings,
  ResolvedMotionStylePreset,
} from '../../types/conanMotion';
import { ConanLogoMark } from '../ConanLogoMark';
import { ConanModeSelector } from '../ConanModeSelector';
import { ExplainerStudioPanel } from './ExplainerStudioPanel';
import { HiggsfieldRenderPanel } from './HiggsfieldRenderPanel';

const STARTER_EXAMPLES: Array<{
  title: string;
  category: MotionCategoryPreference;
  prompt: string;
  tag: string;
}> = [
  {
    title: 'Human Heart Pumping Blood',
    category: 'educational',
    tag: 'Educational',
    prompt: 'Explain how the human heart pumps blood.',
  },
  {
    title: 'Mysterious Classroom',
    category: 'cartoon',
    tag: 'Cartoon',
    prompt: 'Create a funny story where CONAN enters a mysterious classroom.',
  },
  {
    title: 'CONAN AI Brand Intro',
    category: 'creative',
    tag: 'Creative',
    prompt: 'Create a premium animated introduction for CONAN AI.',
  },
];

const PIPELINE_STEPS = [
  'Understanding prompt',
  'Planning scenes',
  'Preparing characters',
  'Creating animation',
  'Synchronizing voice',
  'Validating storyboard',
  'Finalizing production',
];

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

interface ConanMotionWorkspaceProps {
  userId?: string | null;
  isGuest?: boolean;
  onGoHome: () => void;
  onOpenChat: () => void;
}

export function ConanMotionWorkspace({
  userId = null,
  isGuest = true,
  onGoHome,
  onOpenChat,
}: ConanMotionWorkspaceProps) {
  const [studioMode, setStudioMode] = useState<'explainer' | 'character'>('explainer');
  const [prompt, setPrompt] = useState('');
  const [categoryHint, setCategoryHint] = useState<MotionCategoryPreference>('auto');
  const [stylePreset, setStylePreset] = useState<MotionStylePreset>('auto');
  const [aspectRatio, setAspectRatio] = useState<MotionAspectRatio>('16:9');
  const [durationPref, setDurationPref] = useState<MotionDurationPref>('standard');

  const [project, setProject] = useState<MotionProject | null>(null);
  const [savedProjects, setSavedProjects] = useState<MotionProject[]>(() =>
    loadSavedMotionProjects(userId),
  );
  const [quota, setQuota] = useState<MotionQuotaInfo | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [pipelineStageIdx, setPipelineStageIdx] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusNote, setStatusNote] = useState('');

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [selectedSceneIdx, setSelectedSceneIdx] = useState(0);
  const [voiceSettings, setVoiceSettings] = useState<MotionVoiceSettings>({
    muted: false,
    showSubtitles: true,
    rate: 1.02,
    narratorPitch: 1.0,
    conanPitch: 1.12,
    supportingPitch: 0.94,
  });

  // Scene regeneration
  const [isRegeneratingScene, setIsRegeneratingScene] = useState(false);
  const [regenInstruction, setRegenInstruction] = useState('');

  // Export state
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [mascotRefLoaded, setMascotRefLoaded] = useState(false);

  // Neural voice cast state
  const [voicePersonas, setVoicePersonas] = useState<MotionVoicePersona[]>([]);
  const [voicePersonaId, setVoicePersonaId] = useState<string>('auto');
  const [voiceEngineLabel, setVoiceEngineLabel] = useState<string>('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);
  const lastFrameTsRef = useRef<number>(0);
  const lastSpokenSceneRef = useRef<string>('');
  const exportAbortRef = useRef<AbortController | null>(null);
  const planAbortRef = useRef<AbortController | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsObjectUrlRef = useRef<string | null>(null);
  const ttsCacheRef = useRef<Map<string, Blob>>(new Map());
  const stageTimerRef = useRef<number>(0);
  const currentTimeRef = useRef<number>(0);
  currentTimeRef.current = currentTimeSec;

  useEffect(() => {
    setSavedProjects(loadSavedMotionProjects(userId));
  }, [userId]);

  useEffect(() => {
    let active = true;
    void fetchMotionQuota().then((q) => {
      if (active && q) setQuota(q);
    });
    return () => {
      active = false;
    };
  }, [userId, isGuest]);

  useEffect(() => {
    let active = true;
    void fetchMotionVoices().then((cat) => {
      if (!active || !cat) return;
      setVoicePersonas(cat.personas);
      setVoiceEngineLabel(
        cat.elevenLabsConfigured ? 'ElevenLabs' : cat.geminiTtsAvailable ? 'Neural HD' : 'Browser',
      );
    });
    return () => {
      active = false;
    };
  }, []);

  const stopSpeech = useCallback(() => {
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    if (ttsAudioRef.current) {
      try {
        ttsAudioRef.current.pause();
        ttsAudioRef.current.onended = null;
        ttsAudioRef.current.onerror = null;
        ttsAudioRef.current.src = '';
      } catch {
        // ignore
      }
      ttsAudioRef.current = null;
    }
    if (ttsObjectUrlRef.current) {
      try {
        URL.revokeObjectURL(ttsObjectUrlRef.current);
      } catch {
        // ignore
      }
      ttsObjectUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }, []);

  const speakBrowserFallback = useCallback(
    (text: string, speaker: 'narrator' | 'conan' | 'supporting') => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = voiceSettings.rate;
      utter.pitch =
        speaker === 'conan'
          ? voiceSettings.conanPitch
          : speaker === 'supporting'
            ? voiceSettings.supportingPitch
            : voiceSettings.narratorPitch;
      const voices = window.speechSynthesis.getVoices();
      const preferred = pickBestBrowserVoice(
        voices,
        'hinglish',
        speaker === 'supporting' ? 'female' : 'male',
      );
      if (preferred) {
        utter.voice = preferred;
        utter.lang = preferred.lang;
      }
      utter.rate = Math.min(1.06, Math.max(0.92, voiceSettings.rate * 0.96));
      try {
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore
      }
    },
    [voiceSettings],
  );

  const playCachedBlob = useCallback(
    (blob: Blob, fallbackText: string, speaker: 'narrator' | 'conan' | 'supporting') => {
      if (ttsAudioRef.current) {
        try {
          ttsAudioRef.current.pause();
          ttsAudioRef.current.src = '';
        } catch {
          // ignore
        }
      }
      if (ttsObjectUrlRef.current) {
        try {
          URL.revokeObjectURL(ttsObjectUrlRef.current);
        } catch {
          // ignore
        }
      }
      const url = URL.createObjectURL(blob);
      ttsObjectUrlRef.current = url;
      const audio = new Audio(url);
      audio.playbackRate = voiceSettings.rate;
      ttsAudioRef.current = audio;
      audio.onerror = () => {
        speakBrowserFallback(fallbackText, speaker);
      };
      audio.play().catch(() => {
        speakBrowserFallback(fallbackText, speaker);
      });
    },
    [speakBrowserFallback, voiceSettings.rate],
  );

  const getSceneVoiceSpec = useCallback(
    (scene: MotionScene) => {
      const firstLine = scene.dialogue?.[0];
      const text = (scene.narration || firstLine?.text || '').trim();
      const speaker: 'narrator' | 'conan' | 'supporting' =
        firstLine?.speaker === 'conan' || firstLine?.speaker === 'supporting'
          ? firstLine.speaker
          : 'narrator';
      const emotion = firstLine?.emotion || 'warm';
      const cacheKey = `${voicePersonaId}|${speaker}|${emotion}|${text.slice(0, 320)}`;
      return { text, speaker, emotion, cacheKey };
    },
    [voicePersonaId],
  );

  const speakSceneNarration = useCallback(
    (scene: MotionScene) => {
      if (voiceSettings.muted) return;
      stopSpeech();
      const { text, speaker, emotion, cacheKey } = getSceneVoiceSpec(scene);
      if (!text) return;

      const cached = ttsCacheRef.current.get(cacheKey);
      if (cached) {
        playCachedBlob(cached, text, speaker);
      } else {
        const controller = new AbortController();
        ttsAbortRef.current = controller;
        void requestMotionSceneTts({
          text,
          voicePersonaId,
          speaker,
          emotion,
          stylePresetId: loadSavedVoiceStylePresetId(),
          qualityMode: loadSavedVoiceQualityMode(),
          signal: controller.signal,
        })
          .then((res) => {
            if (controller.signal.aborted) return;
            const blob = base64ToAudioBlob(res.audioBase64, res.mimeType);
            if (ttsCacheRef.current.size >= 24) {
              const oldest = ttsCacheRef.current.keys().next().value;
              if (oldest) ttsCacheRef.current.delete(oldest);
            }
            ttsCacheRef.current.set(cacheKey, blob);
            playCachedBlob(blob, text, speaker);
          })
          .catch((err) => {
            if (controller.signal.aborted || (err as Error)?.name === 'AbortError') return;
            speakBrowserFallback(text, speaker);
          });
      }
    },
    [
      getSceneVoiceSpec,
      playCachedBlob,
      project,
      speakBrowserFallback,
      stopSpeech,
      voicePersonaId,
      voiceSettings.muted,
    ],
  );

  // Clean up on unmount
  useEffect(() => {
    return () => {
      stopSpeech();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (stageTimerRef.current) window.clearInterval(stageTimerRef.current);
      exportAbortRef.current?.abort();
      planAbortRef.current?.abort();
    };
  }, [stopSpeech]);

  const dims = useMemo(() => getAspectDimensions(aspectRatio), [aspectRatio]);

  // Draw current frame deterministically whenever time, project, subtitles, or aspect changes
  const renderFrame = useCallback(
    (tSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas || !project) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      drawMotionFrame(ctx, project, tSec, dims.width, dims.height, {
        showSubtitles: voiceSettings.showSubtitles,
        muted: voiceSettings.muted,
      });
    },
    [dims.height, dims.width, project, voiceSettings.muted, voiceSettings.showSubtitles],
  );

  useEffect(() => {
    if (!project) return;
    renderFrame(currentTimeSec);
  }, [currentTimeSec, project, renderFrame]);

  // Smooth requestAnimationFrame playback loop
  useEffect(() => {
    if (!isPlaying || !project) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastFrameTsRef.current = 0;
      return;
    }

    const total = Math.max(0.5, project.totalDurationSec);

    const tick = (now: number) => {
      if (!lastFrameTsRef.current) lastFrameTsRef.current = now;
      const dt = Math.min(0.1, (now - lastFrameTsRef.current) / 1000);
      lastFrameTsRef.current = now;

      const next = currentTimeRef.current + dt;
      if (next >= total) {
        setCurrentTimeSec(total);
        setIsPlaying(false);
        lastSpokenSceneRef.current = '';
        return;
      }

      const { scene, sceneIndex } = findSceneAtTime(project, next);
      if (sceneIndex !== selectedSceneIdx) {
        setSelectedSceneIdx(sceneIndex);
      }
      if (lastSpokenSceneRef.current !== scene.id) {
        lastSpokenSceneRef.current = scene.id;
        speakSceneNarration(scene);
      }

      setCurrentTimeSec(next);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastFrameTsRef.current = 0;
    };
  }, [isPlaying, project, selectedSceneIdx, speakSceneNarration]);

  const handleGenerate = async (overridePrompt?: string, overrideCat?: MotionCategoryPreference) => {
    const cleanPrompt = (overridePrompt ?? prompt).trim();
    if (cleanPrompt.length < 6) {
      setErrorMsg('Please describe the animation you want to create (at least a short sentence).');
      return;
    }

    if (overridePrompt) setPrompt(overridePrompt);
    const chosenCat = overrideCat ?? categoryHint;
    if (overrideCat) setCategoryHint(overrideCat);

    stopSpeech();
    setIsPlaying(false);
    setErrorMsg('');
    setStatusNote('');
    setIsGenerating(true);
    setPipelineStageIdx(0);

    if (stageTimerRef.current) window.clearInterval(stageTimerRef.current);
    stageTimerRef.current = window.setInterval(() => {
      setPipelineStageIdx((prev) => Math.min(PIPELINE_STEPS.length - 2, prev + 1));
    }, 950);

    planAbortRef.current?.abort();
    const controller = new AbortController();
    planAbortRef.current = controller;

    try {
      const res = await requestMotionPlan({
        prompt: cleanPrompt,
        categoryHint: chosenCat,
        aspectRatio,
        durationPref,
        stylePreset,
        signal: controller.signal,
      });
      setPipelineStageIdx(PIPELINE_STEPS.length - 1);
      setProject(res.project);
      setAspectRatio(res.project.aspectRatio);
      if (res.project.stylePreset) setStylePreset(res.project.stylePreset);
      setCurrentTimeSec(0);
      setSelectedSceneIdx(0);
      lastSpokenSceneRef.current = '';
      if (res.quota) setQuota(res.quota);
      const updatedList = saveMotionProject(res.project, userId);
      setSavedProjects(updatedList);
      setStatusNote(`Storyboard ready (${res.project.scenes.length} scenes, ${res.project.totalDurationSec}s).`);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to generate animation plan. Please try again.',
      );
    } finally {
      if (stageTimerRef.current) {
        window.clearInterval(stageTimerRef.current);
        stageTimerRef.current = 0;
      }
      setIsGenerating(false);
    }
  };

  const handleTogglePlay = () => {
    if (!project) return;
    if (isPlaying) {
      setIsPlaying(false);
      stopSpeech();
      return;
    }
    const startAt = currentTimeSec >= project.totalDurationSec - 0.15 ? 0 : currentTimeSec;
    if (startAt === 0) {
      setCurrentTimeSec(0);
      setSelectedSceneIdx(0);
      lastSpokenSceneRef.current = '';
    }
    const { scene } = findSceneAtTime(project, startAt);
    lastSpokenSceneRef.current = scene.id;
    speakSceneNarration(scene);
    setIsPlaying(true);
  };

  const handleJumpToScene = (idx: number, autoPlay = false) => {
    if (!project || !project.scenes[idx]) return;
    stopSpeech();
    const target = project.scenes[idx];
    setSelectedSceneIdx(idx);
    setCurrentTimeSec(target.startSec + 0.02);
    lastSpokenSceneRef.current = '';
    if (autoPlay) {
      lastSpokenSceneRef.current = target.id;
      speakSceneNarration(target);
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
    }
  };

  const handleReplayScene = () => {
    handleJumpToScene(selectedSceneIdx, true);
  };

  const handleRegenerateCurrentScene = async () => {
    if (!project || isRegeneratingScene) return;
    stopSpeech();
    setIsPlaying(false);
    setErrorMsg('');
    setStatusNote('');
    setIsRegeneratingScene(true);

    try {
      const res = await requestRegenerateMotionScene({
        project,
        sceneIndex: selectedSceneIdx,
        instruction: regenInstruction,
      });
      setProject(res.project);
      setCurrentTimeSec(res.scene.startSec + 0.02);
      setRegenInstruction('');
      if (res.quota) setQuota(res.quota);
      setSavedProjects(saveMotionProject(res.project, userId));
      setStatusNote(`Scene ${selectedSceneIdx + 1} updated cleanly.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not regenerate this scene right now.',
      );
    } finally {
      setIsRegeneratingScene(false);
    }
  };

  const handleSaveProject = () => {
    if (!project) return;
    const nextProject = { ...project, aspectRatio, updatedAt: new Date().toISOString() };
    setProject(nextProject);
    setSavedProjects(saveMotionProject(nextProject, userId));
    setStatusNote('Project saved locally on this device.');
  };

  const handleDeleteSaved = (id: string) => {
    setSavedProjects(deleteSavedMotionProject(id, userId));
  };

  const handleExportVideo = async () => {
    if (!project || isExporting) return;
    stopSpeech();
    setIsPlaying(false);
    setErrorMsg('');
    setStatusNote('');
    setIsExporting(true);
    setExportProgress(0);

    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      const result = await exportMotionToWebM(project, aspectRatio, setExportProgress, {
        showSubtitles: voiceSettings.showSubtitles,
        signal: controller.signal,
      });
      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      const slug = project.brief.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48);
      a.href = url;
      a.download = `conan-motion-${slug || 'video'}.webm`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setStatusNote(
        `Exported ${result.width}×${result.height} WebM video (${result.durationSec.toFixed(1)}s).`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Video export failed in this browser.',
      );
    } finally {
      setIsExporting(false);
      setExportProgress(0);
    }
  };

  const handleUploadMascotRef = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await registerMascotReferenceImage('happy', String(reader.result));
        setMascotRefLoaded(true);
        setStatusNote('Custom CONAN mascot reference image applied to preview.');
        renderFrame(currentTimeSec);
      } catch {
        setErrorMsg('Could not load that mascot image.');
      }
    };
    reader.readAsDataURL(file);
  };

  const activeScene = project?.scenes[selectedSceneIdx] || null;

  return (
    <div className="flex min-h-dvh w-full flex-col bg-[#06070b] text-[#f5f7ff]">
      {/* Unified Header with CHAT | TUTOR MODE | MOTION Selector */}
      <header className="sticky top-0 z-30 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#090b10]/95 px-3 py-2 backdrop-blur-md sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              onGoHome();
            }}
            aria-label="Return to CONAN AI home"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 text-slate-300 transition-colors hover:border-white/25 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <ConanLogoMark className="h-7 w-7 shrink-0" />
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-display text-sm font-semibold tracking-tight text-white">
              CONAN MOTION
            </span>
            <span className="hidden text-[11px] text-slate-400 sm:block">
              AI Animation Director
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ConanModeSelector
            activeMode="motion"
            onSelectChat={() => {
              stopSpeech();
              onOpenChat();
            }}
            compact={false}
          />
          {studioMode === 'character' && quota && (
            <span className="hidden rounded-md border border-white/12 bg-white/[0.04] px-2 py-1 font-mono text-[11px] text-slate-300 md:inline whitespace-nowrap">
              {quota.dailyRemaining}/{quota.dailyLimit} left
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-3 py-5 sm:px-5 lg:px-6">
        {/* Studio Mode Switcher */}
        <div
          role="tablist"
          aria-label="Motion studio mode"
          className="inline-flex w-fit items-center gap-1 rounded-xl border border-white/10 bg-[#0b0e16] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={studioMode === 'explainer'}
            onClick={() => {
              stopSpeech();
              setIsPlaying(false);
              setStudioMode('explainer');
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              studioMode === 'explainer'
                ? 'bg-gradient-to-r from-indigo-500/90 to-cyan-500/90 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Film className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Explainer Studio (MP4)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioMode === 'character'}
            onClick={() => setStudioMode('character')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              studioMode === 'character'
                ? 'bg-indigo-500 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Character Motion (WebM)</span>
          </button>
        </div>

        {studioMode === 'explainer' ? (
          <ExplainerStudioPanel userId={userId} isGuest={isGuest} />
        ) : (
        <>
        {/* Notifications */}
        {errorMsg && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/12 px-4 py-2.5 text-sm text-rose-100"
          >
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              className="shrink-0 text-xs font-medium text-rose-200 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}
        {statusNote && !errorMsg && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-100">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              {statusNote}
            </span>
            <button
              type="button"
              onClick={() => setStatusNote('')}
              className="shrink-0 text-xs text-emerald-200 hover:text-white"
            >
              Close
            </button>
          </div>
        )}

        {/* GENERATION PIPELINE OVERLAY CARD */}
        {isGenerating && (
          <section className="mx-auto flex w-full max-w-2xl flex-col gap-4 rounded-2xl border border-indigo-400/25 bg-[#0c101a] p-6">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-400" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold text-white">Directing your animation...</h2>
                <p className="text-xs text-slate-400">
                  Planning scenes, mascot expressions, diagrams, and voice timing.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PIPELINE_STEPS.map((label, idx) => {
                const done = idx < pipelineStageIdx;
                const active = idx === pipelineStageIdx;
                return (
                  <div
                    key={label}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
                      done
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                        : active
                          ? 'border-indigo-400/45 bg-indigo-500/15 text-white'
                          : 'border-white/8 bg-white/[0.02] text-slate-500'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : active ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-indigo-300" />
                    ) : (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-slate-600" />
                    )}
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* STAGE 1: PROMPT COMPOSER (when no active project or user clicks Edit Prompt) */}
        {!project && !isGenerating && (
          <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 py-4 sm:py-8">
            <div className="flex flex-col items-center text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-200">
                <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
                <span>AI Animation Director</span>
              </div>
              <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                Turn any idea into an animated video.
              </h1>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base">
                Educational diagrams, funny CONAN mascot stories, and sleek brand intros — planned, voiced, previewed live, and exported to WebM.
              </p>
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0c1018] p-4 shadow-xl sm:p-5">
              <label htmlFor="motion-prompt" className="sr-only">
                Animation prompt
              </label>
              <textarea
                id="motion-prompt"
                rows={3}
                maxLength={600}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    void handleGenerate();
                  }
                }}
                placeholder="Describe your animation (e.g., Explain how the human heart pumps blood, or create a funny mystery story with CONAN in a classroom)..."
                className="conan-dark-input conan-bare-input w-full resize-none bg-transparent text-sm leading-relaxed text-white caret-[#10b981] placeholder:text-slate-500 focus:outline-none sm:text-base"
              />

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Category */}
                  <select
                    aria-label="Animation category"
                    value={categoryHint}
                    onChange={(e) => setCategoryHint(e.target.value as MotionCategoryPreference)}
                    className="h-9 rounded-lg border border-white/12 bg-[#111622] px-2.5 text-xs font-medium text-slate-200 focus:border-indigo-400 focus:outline-none"
                  >
                    <option value="auto">Auto Category</option>
                    <option value="educational">Educational</option>
                    <option value="cartoon">Cartoon</option>
                    <option value="creative">Creative</option>
                  </select>

                  {/* Aspect Ratio */}
                  <select
                    aria-label="Video aspect ratio"
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value as MotionAspectRatio)}
                    className="h-9 rounded-lg border border-white/12 bg-[#111622] px-2.5 text-xs font-medium text-slate-200 focus:border-indigo-400 focus:outline-none"
                  >
                    <option value="16:9">16:9 Landscape</option>
                    <option value="9:16">9:16 Portrait</option>
                    <option value="1:1">1:1 Square</option>
                  </select>

                  {/* 2D Animation Style */}
                  <select
                    aria-label="2D animation style"
                    value={stylePreset}
                    onChange={(e) => setStylePreset(e.target.value as MotionStylePreset)}
                    className="h-9 rounded-lg border border-white/12 bg-[#111622] px-2.5 text-xs font-medium text-slate-200 focus:border-indigo-400 focus:outline-none"
                  >
                    <option value="auto">Auto 2D Style</option>
                    <option value="flat_vector">Flat Explainer 2D</option>
                    <option value="anime_cel">Anime 2D Cel</option>
                    <option value="lottie_minimal">Crisp UI Motion</option>
                    <option value="chalk_sketch">Chalkboard Sketch</option>
                    <option value="cinematic_neon">Cinematic Promo</option>
                  </select>

                  {/* Duration */}
                  <select
                    aria-label="Animation length"
                    value={durationPref}
                    onChange={(e) => setDurationPref(e.target.value as MotionDurationPref)}
                    className="h-9 rounded-lg border border-white/12 bg-[#111622] px-2.5 text-xs font-medium text-slate-200 focus:border-indigo-400 focus:outline-none"
                  >
                    <option value="short">Short (~25s)</option>
                    <option value="standard">Standard (~35s)</option>
                    <option value="detailed">Detailed (~48s)</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => void handleGenerate()}
                  disabled={isGenerating || prompt.trim().length < 6}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-500 px-5 text-sm font-semibold text-white transition-colors hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Direct Animation</span>
                </button>
              </div>
            </div>

            {/* Starter Prompt Cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {STARTER_EXAMPLES.map((ex) => (
                <button
                  key={ex.title}
                  type="button"
                  onClick={() => void handleGenerate(ex.prompt, ex.category)}
                  className="group flex flex-col items-start gap-2 rounded-xl border border-white/10 bg-[#0b0e16] p-4 text-left transition-colors hover:border-indigo-400/50 hover:bg-[#101524]"
                >
                  <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-indigo-300">
                    {ex.tag}
                  </span>
                  <span className="text-sm font-semibold text-white group-hover:text-indigo-200">
                    {ex.title}
                  </span>
                  <span className="text-xs leading-relaxed text-slate-400">{ex.prompt}</span>
                </button>
              ))}
            </div>

            <HiggsfieldRenderPanel
              promptText={prompt}
              aspectRatio={aspectRatio}
              stylePreset={stylePreset}
              label="Higgsfield AI Cloud Video"
            />

            {/* Saved Projects */}
            {savedProjects.length > 0 && (
              <section className="space-y-3 pt-2">
                <h2 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                  Saved Projects
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {savedProjects.map((saved) => (
                    <div
                      key={saved.id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-white/10 bg-[#0b0e16] p-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setProject(saved);
                          setPrompt(saved.prompt);
                          setAspectRatio(saved.aspectRatio);
                          setCurrentTimeSec(0);
                          setSelectedSceneIdx(0);
                          setIsPlaying(false);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-sm font-semibold text-white hover:text-indigo-300">
                          {saved.brief.title}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400">
                          {saved.brief.category} · {saved.scenes.length} scenes · {saved.totalDurationSec}s
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSaved(saved.id)}
                        aria-label={`Delete ${saved.brief.title}`}
                        className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* STAGE 2: MOTION STUDIO */}
        {project && !isGenerating && (
          <div className="flex flex-col gap-5">
            {/* Project Top Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0b0e16] px-4 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 text-[11px] font-semibold uppercase text-indigo-300">
                    {project.brief.category}
                  </span>
                  <h1 className="truncate text-base font-semibold text-white sm:text-lg">
                    {project.brief.title}
                  </h1>
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-400">{project.brief.subtitle}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    setIsPlaying(false);
                    setProject(null);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.03] px-3 text-xs font-medium text-slate-200 hover:border-white/25 hover:text-white whitespace-nowrap"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit Prompt</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveProject}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.03] px-3 text-xs font-medium text-slate-200 hover:border-white/25 hover:text-white whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportVideo()}
                  disabled={isExporting}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-500 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-400 disabled:opacity-60 whitespace-nowrap"
                >
                  {isExporting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Exporting {exportProgress}%</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Export WebM</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Studio Grid: Canvas Preview + Inspector */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left 8 cols: Canvas Preview + Playback + Timeline */}
              <div className="flex flex-col gap-3 lg:col-span-8">
                {/* Preview Canvas Container */}
                <div className="flex w-full items-center justify-center overflow-hidden rounded-2xl border border-white/12 bg-[#02040a] p-2 sm:p-3">
                  <canvas
                    ref={canvasRef}
                    width={dims.width}
                    height={dims.height}
                    className={`rounded-xl bg-[#02040a] ${
                      aspectRatio === '9:16'
                        ? 'max-h-[540px] w-auto max-w-full aspect-[9/16]'
                        : aspectRatio === '1:1'
                          ? 'max-h-[500px] w-auto max-w-full aspect-square'
                          : 'w-full aspect-video'
                    }`}
                  />
                </div>

                {/* Playback & Scrub Controls */}
                <div className="flex flex-col gap-2.5 rounded-xl border border-white/10 bg-[#0b0e16] p-3">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {formatTime(currentTimeSec)}
                    </span>
                    <input
                      type="range"
                      aria-label="Timeline scrubber"
                      min={0}
                      max={Math.max(1, project.totalDurationSec)}
                      step={0.05}
                      value={currentTimeSec}
                      onChange={(e) => {
                        const t = Number(e.target.value);
                        setCurrentTimeSec(t);
                        const { sceneIndex } = findSceneAtTime(project, t);
                        setSelectedSceneIdx(sceneIndex);
                      }}
                      className="h-1.5 flex-1 cursor-pointer accent-indigo-500"
                    />
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {formatTime(project.totalDurationSec)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleJumpToScene(Math.max(0, selectedSceneIdx - 1), false)}
                        aria-label="Previous scene"
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:border-white/25 hover:text-white"
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={handleTogglePlay}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-4 text-xs font-semibold text-slate-950 hover:bg-indigo-100 whitespace-nowrap"
                      >
                        {isPlaying ? (
                          <>
                            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Play</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleJumpToScene(Math.min(project.scenes.length - 1, selectedSceneIdx + 1), false)}
                        aria-label="Next scene"
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:border-white/25 hover:text-white"
                      >
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={handleReplayScene}
                        title="Replay current scene"
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/10 px-2.5 text-xs text-slate-300 hover:border-white/25 hover:text-white whitespace-nowrap"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">Replay</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Live 2D animation style"
                        value={project.stylePreset || (stylePreset !== 'auto' ? stylePreset : 'flat_vector')}
                        onChange={(e) => {
                          const nextStyle = e.target.value as ResolvedMotionStylePreset;
                          setStylePreset(nextStyle);
                          setProject((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  stylePreset: nextStyle,
                                  brief: { ...prev.brief, stylePreset: nextStyle },
                                  updatedAt: new Date().toISOString(),
                                }
                              : prev,
                          );
                        }}
                        className="h-8 rounded-lg border border-white/10 bg-[#121622] px-2 text-[11px] font-medium text-slate-200 focus:outline-none"
                      >
                        <option value="flat_vector">Flat Explainer 2D</option>
                        <option value="anime_cel">Anime 2D Cel</option>
                        <option value="lottie_minimal">Crisp UI Motion</option>
                        <option value="chalk_sketch">Chalkboard Sketch</option>
                        <option value="cinematic_neon">Cinematic Promo</option>
                      </select>

                      <select
                        aria-label="Preview aspect ratio"
                        value={aspectRatio}
                        onChange={(e) => setAspectRatio(e.target.value as MotionAspectRatio)}
                        className="h-8 rounded-lg border border-white/10 bg-[#121622] px-2 text-[11px] font-medium text-slate-200 focus:outline-none"
                      >
                        <option value="16:9">16:9</option>
                        <option value="9:16">9:16</option>
                        <option value="1:1">1:1</option>
                      </select>

                      <select
                        aria-label="Narrator voice cast"
                        title={voiceEngineLabel ? `Voice engine: ${voiceEngineLabel}` : 'Select human voice cast'}
                        value={voicePersonaId}
                        onChange={(e) => {
                          setVoicePersonaId(e.target.value);
                          lastSpokenSceneRef.current = '';
                          stopSpeech();
                        }}
                        className="h-8 rounded-lg border border-white/10 bg-[#121622] px-2 text-[11px] font-medium text-slate-200 focus:outline-none"
                      >
                        <option value="auto">Auto Cast ({voiceEngineLabel || 'HD'})</option>
                        {(voicePersonas.length > 0
                          ? voicePersonas
                          : [
                              { id: 'kabir', name: 'Kabir', role: 'Mentor' },
                              { id: 'aarav', name: 'Aarav', role: 'Buddy' },
                              { id: 'ananya', name: 'Ananya', role: 'Tutor' },
                              { id: 'rohan', name: 'Rohan', role: 'Host' },
                              { id: 'aria', name: 'Aria', role: 'Narrator' },
                              { id: 'vikram', name: 'Vikram', role: 'Story' },
                              { id: 'maya', name: 'Maya', role: 'Cartoon' },
                              { id: 'dev', name: 'Dev', role: 'Comedy' },
                            ]
                        ).map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} · {v.role}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          setVoiceSettings((s) => {
                            const nextMuted = !s.muted;
                            if (nextMuted) stopSpeech();
                            return { ...s, muted: nextMuted };
                          })
                        }
                        aria-label={voiceSettings.muted ? 'Unmute voice' : 'Mute voice'}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium whitespace-nowrap ${
                          voiceSettings.muted
                            ? 'border-rose-400/35 bg-rose-500/12 text-rose-200'
                            : 'border-white/10 text-slate-300 hover:text-white'
                        }`}
                      >
                        {voiceSettings.muted ? (
                          <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{voiceSettings.muted ? 'Muted' : 'Voice'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setVoiceSettings((s) => ({ ...s, showSubtitles: !s.showSubtitles }))
                        }
                        className={`inline-flex h-8 items-center rounded-lg border px-2.5 text-[11px] font-medium whitespace-nowrap ${
                          voiceSettings.showSubtitles
                            ? 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200'
                            : 'border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        CC
                      </button>
                    </div>
                  </div>
                </div>

                {/* Scene Timeline Strip */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                      Scene Timeline ({project.scenes.length})
                    </h2>
                    <span className="text-[11px] text-slate-500">
                      Browser WebM export · {dims.width}×{dims.height}
                    </span>
                  </div>
                  <div className="flex gap-2.5 overflow-x-auto pb-2">
                    {project.scenes.map((sc, idx) => {
                      const active = idx === selectedSceneIdx;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => handleJumpToScene(idx, false)}
                          className={`flex min-w-[165px] max-w-[200px] shrink-0 flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                            active
                              ? 'border-indigo-400 bg-indigo-500/15 text-white'
                              : 'border-white/10 bg-[#0b0e16] text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wide">
                            <span className={active ? 'text-indigo-300' : 'text-slate-500'}>
                              S{idx + 1} · {sc.role}
                            </span>
                            <span className="font-mono text-slate-400">{sc.durationSec}s</span>
                          </div>
                          <span className="line-clamp-1 text-xs font-semibold">{sc.title}</span>
                          <span className="line-clamp-1 text-[11px] text-slate-400">
                            {sc.assetId !== 'none' ? sc.assetId.replace(/_/g, ' ') : sc.backgroundId.replace(/_/g, ' ')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right 4 cols: Scene Inspector, Character Rig & Single-Scene Regen */}
              <aside className="flex flex-col gap-3.5 lg:col-span-4">
                {activeScene && (
                  <div className="rounded-2xl border border-white/10 bg-[#0b0e16] p-4 space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
                          Scene {activeScene.index + 1} · {activeScene.role}
                        </p>
                        <h2 className="mt-0.5 text-sm font-semibold text-white">
                          {activeScene.title}
                        </h2>
                      </div>
                      <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] text-slate-300">
                        {activeScene.durationSec}s
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <p className="font-medium text-slate-400">Narration</p>
                      <p className="rounded-lg border border-white/8 bg-[#06070b] p-2.5 leading-relaxed text-slate-200">
                        {activeScene.narration}
                      </p>
                    </div>

                    {activeScene.dialogue.length > 0 && (
                      <div className="space-y-1.5 text-xs">
                        <p className="font-medium text-slate-400">Synchronized Dialogue</p>
                        <div className="space-y-1.5">
                          {activeScene.dialogue.map((line, i) => (
                            <div
                              key={i}
                              className="rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-1.5"
                            >
                              <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-indigo-300">
                                <span>{line.speaker}</span>
                                <span className="font-mono text-slate-500">+{line.delaySec}s · {line.emotion}</span>
                              </div>
                              <p className="mt-0.5 text-slate-200">{line.text}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-lg border border-white/8 bg-white/[0.02] p-2">
                        <span className="text-slate-500">Mascot State</span>
                        <p className="mt-0.5 font-medium text-slate-200 capitalize">
                          {activeScene.mascotExpression}
                        </p>
                      </div>
                      <div className="rounded-lg border border-white/8 bg-white/[0.02] p-2">
                        <span className="text-slate-500">Action</span>
                        <p className="mt-0.5 font-medium text-slate-200">
                          {activeScene.mascotAction.replace(/_/g, ' ')}
                        </p>
                      </div>
                      <div className="rounded-lg border border-white/8 bg-white/[0.02] p-2">
                        <span className="text-slate-500">Scene Asset</span>
                        <p className="mt-0.5 font-medium text-slate-200">
                          {activeScene.assetId.replace(/_/g, ' ')}
                        </p>
                      </div>
                      <div className="rounded-lg border border-white/8 bg-white/[0.02] p-2">
                        <span className="text-slate-500">Camera</span>
                        <p className="mt-0.5 font-medium text-slate-200">
                          {activeScene.cameraMove.replace(/_/g, ' ')}
                        </p>
                      </div>
                    </div>

                    {/* Regenerate Single Scene */}
                    <div className="space-y-2 border-t border-white/10 pt-3">
                      <label htmlFor="regen-note" className="text-[11px] font-medium text-slate-400">
                        Regenerate just this scene
                      </label>
                      <input
                        id="regen-note"
                        type="text"
                        maxLength={240}
                        value={regenInstruction}
                        onChange={(e) => setRegenInstruction(e.target.value)}
                        placeholder="Optional twist (e.g., funnier reaction, zoom in)"
                        className="h-9 w-full rounded-lg border border-white/12 bg-[#06070b] px-3 text-xs text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleRegenerateCurrentScene()}
                        disabled={isRegeneratingScene}
                        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-indigo-400/40 bg-indigo-500/15 px-3 text-xs font-semibold text-indigo-100 transition-colors hover:bg-indigo-500/25 disabled:opacity-50"
                      >
                        {isRegeneratingScene ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{isRegeneratingScene ? 'Regenerating...' : `Regenerate Scene ${activeScene.index + 1}`}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Character & Quality Control Panel */}
                <div className="rounded-2xl border border-white/10 bg-[#0b0e16] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                      CONAN Mascot &amp; QC
                    </h3>
                    {project.qcReport && (
                      <span
                        className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          project.qcReport.passed
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        QC {project.qcReport.score}%
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    {mascotRefLoaded
                      ? 'Using your uploaded CONAN mascot reference image.'
                      : 'Using the built-in rigged CONAN mascot (black hair, purple glasses, blue hoodie, yellow collar, red bow).'}
                  </p>
                  <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.03] px-3 text-[11px] font-medium text-slate-200 hover:border-white/25 hover:text-white">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Load Mascot PNG Reference</span>
                    <input
                      type="file"
                      accept="image/png,image/webp,image/jpeg"
                      onChange={handleUploadMascotRef}
                      className="sr-only"
                    />
                  </label>

                  {project.qcReport && (
                    <ul className="space-y-1.5 border-t border-white/10 pt-2.5 text-[11px]">
                      {project.qcReport.checks.map((c) => (
                        <li key={c.name} className="flex items-start gap-2 text-slate-300">
                          <CheckCircle2
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                              c.passed ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="font-medium text-white">{c.name}:</strong>{' '}
                            <span className="text-slate-400">{c.detail}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <HiggsfieldRenderPanel
                  promptText={
                    activeScene?.higgsfieldPrompt?.trim()
                      ? activeScene.higgsfieldPrompt.trim()
                      : activeScene
                        ? `${project.brief.title}. ${activeScene.visualFocus || activeScene.headline}. ${activeScene.narration}`
                        : project.prompt
                  }
                  aspectRatio={aspectRatio}
                  stylePreset={project.stylePreset || stylePreset}
                  label={activeScene ? `Render Scene ${activeScene.index + 1} (Higgsfield)` : 'Higgsfield AI Video'}
                />
              </aside>
            </div>
          </div>
        )}
        </>
        )}
      </main>
    </div>
  );
}
