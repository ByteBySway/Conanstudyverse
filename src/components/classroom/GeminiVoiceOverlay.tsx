import { useEffect, useRef } from 'react';
import { Layers, Mic, MicOff, Pause, X } from 'lucide-react';
import type { ClassroomLanguage } from '../../lib/classroom/types';

export type GeminiVoiceState = 'idle' | 'listening' | 'thinking' | 'speaking';

interface GeminiLiveOrbCanvasProps {
  state: GeminiVoiceState;
  audioLevel: number; // 0..1 real Web Audio mic RMS or simulated speaking envelope
  isDark: boolean;
  size?: number;
  className?: string;
}

const STATE_PALETTES: Record<
  GeminiVoiceState,
  Array<[number, number, number]>
> = {
  idle: [
    [66, 133, 244],   // Gemini Blue
    [139, 92, 246],   // Soft Violet
    [34, 211, 238],   // Cyan Mist
    [16, 185, 129],   // Subtle Emerald
  ],
  listening: [
    [56, 189, 248],   // Sky Cyan
    [66, 133, 244],   // Electric Blue
    [168, 85, 247],   // Vivid Violet
    [236, 72, 153],   // Subtle Rose Highlight
  ],
  thinking: [
    [129, 140, 248],  // Indigo Glow
    [167, 139, 250],  // Lavender
    [45, 212, 191],   // Teal Shimmer
    [96, 165, 250],   // Bright Blue
  ],
  speaking: [
    [16, 185, 129],   // Emerald Voice
    [56, 189, 248],   // Cyan Wave
    [99, 102, 241],   // Indigo Harmonic
    [192, 132, 252],  // Soft Violet
  ],
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 60fps organic fluid Gemini-Live–style orb rendered on HTML5 Canvas.
 * Uses layered polar-harmonic morphing blobs + rotating specular highlights +
 * soft screen-blended aurora halos for smooth performance on phones and laptops.
 */
export function GeminiLiveOrbCanvas({
  state,
  audioLevel,
  isDark,
  size = 320,
  className = '',
}: GeminiLiveOrbCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ state, audioLevel, isDark });

  useEffect(() => {
    propsRef.current = { state, audioLevel, isDark };
  }, [state, audioLevel, isDark]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let t = 0;
    let smoothLevel = 0;
    let smoothColors = STATE_PALETTES[propsRef.current.state].map((c) => [...c]);

    const drawBlob = (
      cx: number,
      cy: number,
      baseR: number,
      phase: number,
      amp: number,
      rgb: number[],
      alpha: number,
      stretchX = 1,
      stretchY = 1,
      rot = 0,
    ) => {
      const steps = 64;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.scale(stretchX, stretchY);
      ctx.beginPath();
      for (let i = 0; i <= steps; i += 1) {
        const theta = (i / steps) * Math.PI * 2;
        const w1 = Math.sin(theta * 3 + phase) * amp;
        const w2 = Math.cos(theta * 5 - phase * 1.35) * (amp * 0.55);
        const w3 = Math.sin(theta * 2 + phase * 0.7) * (amp * 0.45);
        const r = baseR + w1 + w2 + w3;
        const x = Math.cos(theta) * r;
        const y = Math.sin(theta) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      const grad = ctx.createRadialGradient(-baseR * 0.22, -baseR * 0.22, baseR * 0.1, 0, 0, baseR * 1.25);
      grad.addColorStop(0, `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${Math.min(1, alpha * 1.2)})`);
      grad.addColorStop(0.68, `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${alpha * 0.65})`);
      grad.addColorStop(1, `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, 0)`);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    };

    const drawRingWave = (
      cx: number,
      cy: number,
      baseR: number,
      phase: number,
      amp: number,
      rgb: number[],
      alpha: number,
      lineWidth: number,
    ) => {
      const steps = 96;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= steps; i += 1) {
        const theta = (i / steps) * Math.PI * 2;
        const ripple =
          Math.sin(theta * 4 + phase) * amp +
          Math.cos(theta * 7 - phase * 1.6) * (amp * 0.4);
        const r = baseR + ripple;
        const x = cx + Math.cos(theta) * r;
        const y = cy + Math.sin(theta) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${alpha})`;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
      ctx.restore();
    };

    const frame = () => {
      const { state: st, audioLevel: lvl, isDark: dark } = propsRef.current;

      // Smoothly interpolate color palette across states
      const targetPalette = STATE_PALETTES[st];
      for (let i = 0; i < 4; i += 1) {
        for (let c = 0; c < 3; c += 1) {
          smoothColors[i][c] = lerp(smoothColors[i][c], targetPalette[i][c], 0.06);
        }
      }

      // Compute organic speech envelope for speaking/thinking when raw mic isn't driving it
      let targetLevel = lvl;
      if (st === 'speaking') {
        targetLevel = Math.max(
          lvl,
          0.32 + Math.abs(Math.sin(t * 5.2)) * 0.28 + Math.abs(Math.sin(t * 11.7)) * 0.16,
        );
      } else if (st === 'thinking') {
        targetLevel = 0.22 + Math.sin(t * 2.8) * 0.08;
      } else if (st === 'idle') {
        targetLevel = 0.06 + Math.sin(t * 1.4) * 0.03;
      }
      smoothLevel = lerp(smoothLevel, targetLevel, st === 'listening' ? 0.22 : 0.09);

      const speed =
        reducedMotion
          ? 0.004
          : st === 'listening'
            ? 0.036 + smoothLevel * 0.04
            : st === 'speaking'
              ? 0.042
              : st === 'thinking'
                ? 0.052
                : 0.015;
      t += speed;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;
      const unit = w * 0.24;
      const scalePulse = 1 + smoothLevel * (st === 'listening' ? 0.22 : st === 'speaking' ? 0.16 : 0.06);
      const baseR = unit * scalePulse;

      // Ambient outer radial aura glow
      const auraGrad = ctx.createRadialGradient(cx, cy, baseR * 0.2, cx, cy, w * 0.49);
      auraGrad.addColorStop(
        0,
        `rgba(${Math.round(smoothColors[0][0])}, ${Math.round(smoothColors[0][1])}, ${Math.round(smoothColors[0][2])}, ${dark ? 0.36 : 0.24})`,
      );
      auraGrad.addColorStop(
        0.55,
        `rgba(${Math.round(smoothColors[2][0])}, ${Math.round(smoothColors[2][1])}, ${Math.round(smoothColors[2][2])}, ${dark ? 0.16 : 0.1})`,
      );
      auraGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = auraGrad;
      ctx.fillRect(0, 0, w, h);

      // Blend fluid aurora petals cleanly
      ctx.save();
      ctx.globalCompositeOperation = dark ? 'screen' : 'source-over';

      const wobbleAmp = unit * (0.08 + smoothLevel * (st === 'listening' ? 0.28 : 0.18));

      // Four counter-rotating iridescent Gemini lobes
      drawBlob(
        cx + Math.cos(t * 1.1) * unit * 0.12,
        cy + Math.sin(t * 0.9) * unit * 0.1,
        baseR * 1.05,
        t * 1.4,
        wobbleAmp,
        smoothColors[0],
        dark ? 0.72 : 0.56,
        1.1,
        0.95,
        t * 0.4,
      );
      drawBlob(
        cx - Math.cos(t * 0.85) * unit * 0.13,
        cy + Math.cos(t * 1.2) * unit * 0.11,
        baseR * 0.98,
        -t * 1.6 + 1.4,
        wobbleAmp * 0.95,
        smoothColors[1],
        dark ? 0.68 : 0.52,
        0.96,
        1.08,
        -t * 0.55,
      );
      drawBlob(
        cx + Math.sin(t * 1.35) * unit * 0.1,
        cy - Math.cos(t * 0.95) * unit * 0.12,
        baseR * 0.94,
        t * 1.9 + 2.8,
        wobbleAmp * 1.05,
        smoothColors[2],
        dark ? 0.64 : 0.48,
        1.06,
        0.94,
        t * 0.75,
      );
      drawBlob(
        cx - Math.sin(t * 1.05) * unit * 0.08,
        cy - Math.sin(t * 1.4) * unit * 0.08,
        baseR * 0.82,
        -t * 2.1 + 4.1,
        wobbleAmp * 0.85,
        smoothColors[3],
        dark ? 0.55 : 0.36,
        1.04,
        0.96,
        -t * 0.65,
      );

      // Luminous central star-core orb
      const coreR = baseR * (0.62 + smoothLevel * 0.08);
      const coreGrad = ctx.createRadialGradient(
        cx - coreR * 0.25,
        cy - coreR * 0.28,
        coreR * 0.08,
        cx,
        cy,
        coreR,
      );
      if (dark) {
        coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        coreGrad.addColorStop(
          0.42,
          `rgba(${Math.round(smoothColors[0][0])}, ${Math.round(smoothColors[0][1])}, ${Math.round(smoothColors[0][2])}, 0.72)`,
        );
        coreGrad.addColorStop(
          0.85,
          `rgba(${Math.round(smoothColors[1][0])}, ${Math.round(smoothColors[1][1])}, ${Math.round(smoothColors[1][2])}, 0.28)`,
        );
        coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      } else {
        coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
        coreGrad.addColorStop(
          0.55,
          `rgba(${Math.round(smoothColors[0][0])}, ${Math.round(smoothColors[0][1])}, ${Math.round(smoothColors[0][2])}, 0.45)`,
        );
        coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      }
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();

      // Dynamic harmonic rings reacting sharply in listening & speaking states
      if (st === 'listening' || st === 'speaking' || st === 'thinking') {
        const ringAmp = unit * (0.04 + smoothLevel * (st === 'listening' ? 0.16 : 0.11));
        drawRingWave(
          cx,
          cy,
          baseR * 1.18,
          t * 2.4,
          ringAmp,
          smoothColors[0],
          dark ? 0.52 : 0.42,
          2.2 * dpr,
        );
        drawRingWave(
          cx,
          cy,
          baseR * 1.32,
          -t * 1.9 + 1.1,
          ringAmp * 0.85,
          smoothColors[2],
          dark ? 0.34 : 0.26,
          1.4 * dpr,
        );
      }

      ctx.restore();

      // Subtle crisp Gemini-style 4-point sparkle inside the core
      const sparkleScale = baseR * (0.22 + smoothLevel * 0.08);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(st === 'thinking' ? t * 0.9 : Math.sin(t * 0.6) * 0.12);
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const ang = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? sparkleScale : sparkleScale * 0.28;
        const x = Math.cos(ang) * r;
        const y = Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = dark ? 'rgba(255, 255, 255, 0.92)' : 'rgba(255, 255, 255, 0.98)';
      ctx.fill();
      ctx.restore();

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    />
  );
}

interface GeminiVoiceOverlayProps {
  open: boolean;
  state: GeminiVoiceState;
  audioLevel: number;
  isDark: boolean;
  caption: string;
  engineLabel: string;
  language: ClassroomLanguage;
  hasLesson: boolean;
  onChangeLanguage: (lang: ClassroomLanguage) => void;
  onPrimaryAction: () => void;
  onInterrupt: () => void;
  onOpenBoard: () => void;
  onClose: () => void;
}

const LANG_PILLS: Array<{ id: ClassroomLanguage; label: string }> = [
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'en-IN', label: 'English' },
  { id: 'hi-IN', label: 'हिन्दी' },
];

export function GeminiVoiceOverlay({
  open,
  state,
  audioLevel,
  isDark,
  caption,
  engineLabel,
  language,
  hasLesson,
  onChangeLanguage,
  onPrimaryAction,
  onInterrupt,
  onOpenBoard,
  onClose,
}: GeminiVoiceOverlayProps) {
  // Close cleanly with Escape or toggle listen/interrupt with Space
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === ' ' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        if (state === 'speaking') onInterrupt();
        else onPrimaryAction();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onInterrupt, onPrimaryAction, open, state]);

  if (!open) return null;

  const statusText =
    state === 'listening'
      ? 'Listening live…'
      : state === 'thinking'
        ? 'Thinking…'
        : state === 'speaking'
          ? 'Speaking'
          : 'Tap to speak';

  const glowBarGradient =
    state === 'speaking'
      ? 'linear-gradient(90deg, rgba(16,185,129,0) 0%, rgba(16,185,129,0.85) 28%, rgba(56,189,248,0.95) 50%, rgba(139,92,246,0.85) 72%, rgba(139,92,246,0) 100%)'
      : state === 'listening'
        ? 'linear-gradient(90deg, rgba(56,189,248,0) 0%, rgba(66,133,244,0.9) 30%, rgba(168,85,247,0.95) 52%, rgba(236,72,153,0.75) 74%, rgba(236,72,153,0) 100%)'
        : state === 'thinking'
          ? 'linear-gradient(90deg, rgba(99,102,241,0) 0%, rgba(129,140,248,0.85) 35%, rgba(45,212,191,0.9) 55%, rgba(167,139,250,0.8) 75%, rgba(167,139,250,0) 100%)'
          : 'linear-gradient(90deg, rgba(66,133,244,0) 0%, rgba(66,133,244,0.45) 50%, rgba(66,133,244,0) 100%)';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live Voice Conversation"
      className="fixed inset-0 z-50 flex flex-col justify-between overflow-hidden bg-zinc-50/96 text-zinc-900 backdrop-blur-xl transition-opacity duration-200 dark:bg-[#05060A]/96 dark:text-zinc-100"
    >
      {/* Top Minimal Header */}
      <div className="flex h-16 shrink-0 items-center justify-between px-5 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold tracking-[0.16em] text-zinc-900 dark:text-zinc-100">
            CONAN NEURO
          </span>
          <span className="h-1 w-1 rounded-full bg-zinc-400 dark:bg-zinc-600" aria-hidden="true" />
          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            {engineLabel || 'Gemini Live'}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Exit live voice view"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white/80 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Center Interactive Gemini Fluid Orb */}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 text-center">
        <button
          type="button"
          onClick={state === 'speaking' ? onInterrupt : onPrimaryAction}
          aria-label={
            state === 'listening'
              ? 'Stop listening'
              : state === 'speaking'
                ? 'Interrupt and speak'
                : 'Tap to start speaking'
          }
          className="group relative flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/70"
        >
          <GeminiLiveOrbCanvas
            state={state}
            audioLevel={audioLevel}
            isDark={isDark}
            size={300}
            className="transition-transform duration-200 group-hover:scale-[1.03] sm:scale-110"
          />
        </button>

        <p className="mt-4 text-xs font-medium tracking-[0.12em] text-zinc-500 uppercase dark:text-zinc-400">
          {statusText}
        </p>

        <p className="mt-3 min-h-[60px] max-w-lg text-lg leading-relaxed font-medium text-zinc-800 sm:text-xl dark:text-zinc-100 [text-wrap:balance]">
          {caption ||
            (state === 'listening'
              ? 'Speak naturally in Hindi, English, or Hinglish…'
              : state === 'thinking'
                ? 'Preparing your answer…'
                : state === 'speaking'
                  ? 'Tap orb anytime to interrupt'
                  : 'Tap the orb or microphone to start talking')}
        </p>
      </div>

      {/* Bottom Floating Controls */}
      <div className="relative flex shrink-0 flex-col items-center gap-4 px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-3">
        {/* Language Selector Pill */}
        <div className="flex items-center gap-1 rounded-full border border-zinc-200 bg-white/85 p-1 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/85">
          {LANG_PILLS.map((l) => {
            const active = language === l.id;
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => onChangeLanguage(l.id)}
                className={`rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {l.label}
              </button>
            );
          })}
        </div>

        {/* Action Buttons Row */}
        <div className="flex items-center justify-center gap-4">
          {hasLesson && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBoard();
              }}
              aria-label="Open visual teaching board"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 shadow-sm transition-colors hover:border-emerald-500/60 hover:text-emerald-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:text-emerald-400"
            >
              <Layers className="h-5 w-5" />
            </button>
          )}

          {state === 'speaking' ? (
            <button
              type="button"
              onClick={onInterrupt}
              aria-label="Pause or interrupt AI voice"
              className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/30 transition-transform hover:scale-105"
            >
              <Pause className="h-6 w-6" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onPrimaryAction}
              aria-label={state === 'listening' ? 'Stop listening' : 'Start speaking'}
              className={`flex h-16 w-16 items-center justify-center rounded-full text-white shadow-lg transition-all hover:scale-105 ${
                state === 'listening'
                  ? 'bg-gradient-to-tr from-blue-500 via-violet-500 to-pink-500 shadow-violet-500/35'
                  : 'bg-zinc-900 shadow-zinc-900/25 dark:bg-white dark:text-zinc-900'
              }`}
            >
              {state === 'listening' ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice overlay"
            className="flex h-12 w-12 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 shadow-sm transition-colors hover:bg-zinc-100 hover:text-rose-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:hover:text-rose-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Iconic Gemini Live Bottom Luminous Light Ribbon */}
        <div
          aria-hidden="true"
          style={{
            background: glowBarGradient,
            opacity: state === 'idle' ? 0.35 : Math.min(1, 0.55 + audioLevel * 0.6),
            transform: `scaleX(${state === 'idle' ? 0.65 : 0.85 + Math.min(0.25, audioLevel * 0.3)})`,
          }}
          className="pointer-events-none h-[4px] w-full max-w-xl rounded-full transition-all duration-150"
        />
      </div>
    </div>
  );
}
