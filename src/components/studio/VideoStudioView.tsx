import { useState } from 'react';
import { Clapperboard, Info } from 'lucide-react';
import { ExplainerStudioPanel } from '../motion/ExplainerStudioPanel';
import type {
  MediaStudioCapabilities,
  VideoAspectRatio,
  VideoDurationSec,
  VideoStyleOption,
} from '../../types/mediaStudio';

interface VideoStudioViewProps {
  userId: string | null;
  isGuest: boolean;
  capabilities: MediaStudioCapabilities | null;
  onOpenMotion?: () => void;
}

const VIDEO_STYLES: Array<{ id: VideoStyleOption; label: string }> = [
  { id: 'explainer', label: 'Explainer' },
  { id: 'animation', label: 'Animation' },
  { id: 'cartoon', label: 'Cartoon' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: '3d', label: '3D' },
  { id: 'product_ad', label: 'Product Ad' },
];

const ASPECT_RATIOS: VideoAspectRatio[] = ['16:9', '9:16'];
const DURATIONS: VideoDurationSec[] = [5, 8, 10, 15];

export function VideoStudioView({
  userId,
  isGuest,
  capabilities,
  onOpenMotion,
}: VideoStudioViewProps) {
  const [selectedStyle, setSelectedStyle] = useState<VideoStyleOption>('explainer');
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('16:9');
  const [durationSec, setDurationSec] = useState<VideoDurationSec>(10);

  const isExplainer = selectedStyle === 'explainer';
  const higgsfieldReady = Boolean(capabilities?.higgsfieldConfigured);
  const aiVideoReady = Boolean(capabilities?.aiVideoConfigured);

  return (
    <div className="conan-fade-up min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 py-5 sm:px-6 lg:py-7">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        {/* Heading */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
              Video Studio
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {isExplainer
                ? 'Generate real narrated MP4 explainer videos with subtitles and Android-ready downloads.'
                : 'Live availability for generative AI video styles.'}
            </p>
          </div>
          {capabilities?.explainerMp4Ready && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              MP4 engine ready
            </p>
          )}
        </div>

        {/* Clean Style Selector */}
        <div
          role="tablist"
          aria-label="Video style"
          className="flex gap-2 overflow-x-auto pb-1"
        >
          {VIDEO_STYLES.map((opt) => {
            const active = selectedStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedStyle(opt.id)}
                className={`min-h-[40px] shrink-0 rounded-xl border px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:border-blue-400 dark:bg-blue-400/15 dark:text-blue-200'
                    : 'border-slate-900/10 bg-white text-slate-700 hover:border-slate-900/25 dark:border-white/10 dark:bg-[#11141c] dark:text-slate-300 dark:hover:border-white/25'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Active Video Surface */}
        {isExplainer ? (
          <div className="rounded-2xl border border-slate-900/10 bg-[#0b0e16] p-3 text-slate-100 sm:p-5 dark:border-white/10">
            <ExplainerStudioPanel userId={userId} isGuest={isGuest} />
          </div>
        ) : (
          <div className="flex flex-col gap-5 rounded-2xl border border-slate-900/10 bg-white p-5 sm:p-6 dark:border-white/10 dark:bg-[#11141c]">
            <div>
              <label
                htmlFor="conan-video-prompt"
                className="mb-2 block text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                Video prompt
              </label>
              <textarea
                id="conan-video-prompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={4}
                maxLength={1000}
                placeholder={`Describe your ${selectedStyle.replace('_', ' ')} video scene cleanly…`}
                className="w-full resize-none rounded-2xl border border-slate-900/12 bg-slate-50 px-4 py-3 text-[15px] leading-relaxed text-slate-950 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-white/12 dark:bg-[#090a0d] dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Aspect ratio
                </p>
                <div className="inline-grid grid-cols-2 rounded-xl border border-slate-900/10 bg-slate-200/70 p-0.5 dark:border-white/10 dark:bg-white/[0.06]">
                  {ASPECT_RATIOS.map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => setAspectRatio(ratio)}
                      className={`min-h-[36px] rounded-[10px] px-3.5 text-xs font-medium tabular-nums transition-colors ${
                        aspectRatio === ratio
                          ? 'bg-white text-slate-950 shadow-sm dark:bg-[#1a1f2c] dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {ratio}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Duration
                </p>
                <div className="inline-grid grid-cols-4 rounded-xl border border-slate-900/10 bg-slate-200/70 p-0.5 dark:border-white/10 dark:bg-white/[0.06]">
                  {DURATIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setDurationSec(sec)}
                      className={`min-h-[36px] rounded-[10px] px-3 text-xs font-medium tabular-nums transition-colors ${
                        durationSec === sec
                          ? 'bg-white text-slate-950 shadow-sm dark:bg-[#1a1f2c] dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {!aiVideoReady ? (
              <div className="flex flex-col gap-4 rounded-xl border border-slate-900/10 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-start gap-3">
                  <Info className="mt-0.5 h-5 w-5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                  <div className="max-w-xl">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      Generative AI video is not enabled for this style
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {capabilities?.aiVideoReason ||
                        'Animation, cartoon, cinematic, 3D, and product ad video generation require an active cloud video provider. CONAN never simulates video using static or looping images.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedStyle('explainer')}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                >
                  <Clapperboard className="h-4 w-4" aria-hidden="true" />
                  <span>Use Explainer MP4</span>
                </button>
              </div>
            ) : higgsfieldReady && onOpenMotion ? (
              <button
                type="button"
                onClick={onOpenMotion}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
              >
                <Clapperboard className="h-4 w-4" aria-hidden="true" />
                <span>Open Motion Studio</span>
              </button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
