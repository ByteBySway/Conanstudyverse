import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Cpu,
  Monitor,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import type { PublicPageView } from '../../lib/seo';
import { ConanNavbar } from '../ConanNavbar';
import { ConanSiteFooter } from '../ConanVisionFooter';
import { NeuroInterfacePreview } from '../neuro/NeuroInterfacePreview';

interface ConanNeuroPageProps {
  isSignedIn: boolean;
  onNavigatePage: (view: PublicPageView) => void;
  onNavigateHomeSection: (sectionId: string) => void;
  onOpenWorkspace: () => void;
  onOpenLearn?: () => void;
}

const CAPABILITIES = [
  {
    number: '01',
    title: 'Screen Intelligence',
    summary:
      'Understand authorised screen content when you ask — including lecture pauses, PDFs, diagrams, charts, and selected text.',
    details: [
      'Region-specific screen selection before analysis',
      'Explains textbook diagrams, charts, and code snippets',
      'Clear explanations in English, Hindi, and Hinglish',
    ],
  },
  {
    number: '02',
    title: 'Natural Voice Interaction',
    summary:
      'Designed for natural voice conversations across Indian English and Hinglish, with fast streaming replies you can interrupt anytime.',
    details: [
      'Push-to-talk and configurable voice activation',
      'Natural text-to-speech playback with voice preferences',
      'Seamless switching between voice and quick text input',
    ],
  },
  {
    number: '03',
    title: 'Smart Device Actions',
    summary:
      'Assist with everyday study and productivity workflows — summarising, rewriting, opening supported apps, and preparing shortcuts.',
    details: [
      'Side-by-side preview before modifying important text',
      'Explicit confirmation required for edits and sensitive steps',
      'No silent destructive actions in the background',
    ],
  },
  {
    number: '04',
    title: 'Context-Aware Assistance',
    summary:
      'Maintains relevant context during an active chapter or task so follow-up questions feel connected without repeating yourself.',
    details: [
      'Scoped to your current study or work session',
      'One-click button to clear active task context',
      'Transparent controls over what stays retained',
    ],
  },
];

const ROUTING_TIERS = [
  {
    label: 'Tier 1',
    title: 'Local Command Engine',
    description:
      'Handles instant overlay controls, window state, mute toggles, and approved local shortcuts directly on your device without waiting for the cloud.',
  },
  {
    label: 'Tier 2',
    title: 'Fast AI Processing',
    description:
      'Routes short voice prompts, quick definitions, translations, and concise summaries through the existing CONAN backend for responsive replies.',
  },
  {
    label: 'Tier 3',
    title: 'Advanced Reasoning',
    description:
      'Handles multi-step derivations, dense PDF pages, diagram breakdowns, and structured document rewrites securely server-side.',
  },
];

const ROADMAP_PHASES = [
  {
    phase: 'Phase 1',
    title: 'Web Product Experience',
    status: 'Active',
    scope: 'Dedicated /neuro overview, interactive floating interface preview, architecture blueprint, and transparent Download Centre inside conanstudy.co.in.',
  },
  {
    phase: 'Phase 2',
    title: 'Windows Desktop Prototype',
    status: 'Planned',
    scope: 'C# / .NET with WinUI 3 floating edge notch, authorised Windows Graphics Capture region selection, and microphone input.',
  },
  {
    phase: 'Phase 3',
    title: 'Streaming Backend & Context',
    status: 'Planned',
    scope: 'Low-latency streaming AI responses, voice synthesis, and session-scoped task memory wired to the existing CONAN backend.',
  },
  {
    phase: 'Phase 4',
    title: 'Approved Device Actions',
    status: 'Planned',
    scope: 'Windows UI Automation helpers for supported controls with preview diffs and explicit user confirmation workflows.',
  },
  {
    phase: 'Phase 5',
    title: 'Android Companion App',
    status: 'Planned',
    scope: 'Kotlin & Jetpack Compose floating bubble with permission-first MediaProjection sharing, overlay controls, and local Room storage.',
  },
  {
    phase: 'Phase 6',
    title: 'Cross-Device Sync',
    status: 'Planned',
    scope: 'Optional continuity across Windows, Android, and CONAN web accounts using existing authentication and privacy controls.',
  },
];

const NEURO_FAQS = [
  {
    question: 'Is CONAN NEURO available to download right now?',
    answer:
      'No. The native Windows and Android applications are currently in development and do not have public installers yet. You can explore the interactive interface preview on this page or use CONAN AI live in your browser today via Chat and Tutor Display Mode.',
  },
  {
    question: 'Does CONAN NEURO continuously record my screen or microphone?',
    answer:
      'No. Screen context and microphone access are designed to be strictly permission-based and off by default until you explicitly activate them. The interface displays active screen and mic states clearly at all times.',
  },
  {
    question: 'How does CONAN NEURO connect to the existing CONAN AI platform?',
    answer:
      'CONAN NEURO is a product inside the CONAN AI ecosystem. It is architected to authenticate against the existing CONAN backend so API credentials remain strictly server-side and are never embedded inside desktop or mobile binaries.',
  },
  {
    question: 'What languages will CONAN NEURO support?',
    answer:
      'Like CONAN AI on the web, NEURO is designed for English (including Indian English), Hindi, and Hinglish across both voice recognition and explained responses.',
  },
];

const HERO_IMAGE = '/src/assets/images/neuro_hero_workspace_1797945690444.jpg';
const CROSS_DEVICE_IMAGE = '/src/assets/images/neuro_cross_device_1797945693083.jpg';

export function ConanNeuroPage({
  isSignedIn,
  onNavigatePage,
  onNavigateHomeSection,
  onOpenWorkspace,
  onOpenLearn,
}: ConanNeuroPageProps) {
  const [heroImgError, setHeroImgError] = useState(false);
  const [deviceImgError, setDeviceImgError] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const scrollToSection = (sectionId: string) => {
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    }
  };

  const handleOpenLiveLearn = () => {
    if (onOpenLearn) {
      onOpenLearn();
      return;
    }
    window.history.pushState(null, '', '/learn');
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <div className="min-h-screen bg-[#010205] text-[#f5f7ff]">
      <ConanNavbar
        activeView="neuro"
        onNavigatePage={onNavigatePage}
        onNavigateToSection={onNavigateHomeSection}
        onOpenWorkspace={onOpenWorkspace}
        onOpenLearn={onOpenLearn}
        isSignedIn={isSignedIn}
      />

      <main className="pt-16">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-white/10 bg-[#010205]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_65%_55%_at_50%_42%,rgba(34,211,238,0.12),rgba(7,16,32,0.7)_48%,#010205_85%)]"
          />
          {!heroImgError && (
            <img
              src={HERO_IMAGE}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgError(true)}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-45"
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#010205]/70 via-[#010205]/55 to-[#010205]"
          />

          <div className="relative mx-auto flex min-h-[78svh] max-w-7xl flex-col justify-center px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
              className="max-w-3xl"
            >
              <p className="text-xs font-medium tracking-[0.2em] text-cyan-300/90 uppercase">
                CONAN AI Ecosystem · Cross-Device Companion
              </p>

              <h1 className="mt-5 font-display text-5xl font-semibold tracking-[0.06em] text-white sm:text-6xl lg:text-7xl">
                CONAN NEURO
              </h1>

              <p className="mt-4 font-display text-lg font-medium tracking-[0.14em] text-slate-200 uppercase sm:text-xl">
                Intelligence that moves with you.
              </p>

              <p className="mt-6 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
                A new way to interact with your devices, your screen and your digital world.
              </p>

              <div className="mt-10 flex flex-wrap items-center gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => scrollToSection('capabilities')}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-white px-6 py-2.5 text-sm font-semibold text-[#02050c] transition-colors hover:bg-cyan-100 whitespace-nowrap"
                >
                  <span>Explore NEURO</span>
                  <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection('windows-download')}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/20 bg-[#071020]/70 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-md transition-colors hover:border-cyan-400/50 hover:text-cyan-100 whitespace-nowrap"
                >
                  <Monitor className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                  <span>Download for Windows</span>
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection('android-download')}
                  className="inline-flex min-h-[46px] items-center gap-2 px-3 py-2.5 text-sm font-medium text-slate-300 underline decoration-white/25 underline-offset-8 transition-colors hover:text-white hover:decoration-cyan-400 whitespace-nowrap"
                >
                  <Smartphone className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  <span>Android Coming Soon</span>
                </button>
              </div>
            </motion.div>

            <div className="mt-16 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/10 pt-5 text-xs text-slate-400">
              <span>Windows 10/11 · In development</span>
              <span>Android 10+ · In development</span>
              <span>
                Live web tutoring available now in{' '}
                <button
                  type="button"
                  onClick={handleOpenLiveLearn}
                  className="text-cyan-300 underline underline-offset-4 hover:text-white"
                >
                  Tutor Display Mode
                </button>
              </span>
            </div>
          </div>
        </section>

        {/* Interactive Floating Overlay Preview */}
        <section
          id="preview"
          className="scroll-mt-20 border-b border-white/10 bg-[#02050c] py-20 lg:py-24"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <NeuroInterfacePreview
              reducedMotion={reducedMotion}
              onOpenLearn={onOpenLearn}
            />
          </div>
        </section>

        {/* Core Capabilities 01–04 */}
        <section
          id="capabilities"
          className="scroll-mt-20 border-b border-white/10 bg-[#010205] py-20 lg:py-28"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium tracking-[0.2em] text-cyan-300/90 uppercase">
                Core capabilities
              </p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                Built to understand context without interrupting your work.
              </h2>
            </div>

            <div className="mt-14 divide-y divide-white/10 border-t border-b border-white/10">
              {CAPABILITIES.map((cap) => (
                <div
                  key={cap.number}
                  className="grid grid-cols-1 gap-6 py-9 lg:grid-cols-12 lg:gap-10"
                >
                  <div className="lg:col-span-1">
                    <span className="font-mono-tabular text-sm text-cyan-300/80">
                      {cap.number}
                    </span>
                  </div>
                  <div className="lg:col-span-4">
                    <h3 className="font-display text-xl font-medium text-white sm:text-2xl">
                      {cap.title}
                    </h3>
                  </div>
                  <div className="space-y-4 lg:col-span-7">
                    <p className="text-base leading-7 text-slate-300">{cap.summary}</p>
                    <ul className="space-y-1.5 text-sm text-slate-400">
                      {cap.details.map((detail) => (
                        <li key={detail} className="flex items-start gap-2.5">
                          <span
                            aria-hidden="true"
                            className="mt-2 h-1 w-1 shrink-0 rounded-full bg-cyan-400/70"
                          />
                          <span>{detail}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>

            {/* 05. Cross-Device Experience */}
            <div className="mt-20 grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-5">
                <span className="font-mono-tabular text-sm text-cyan-300/80">05</span>
                <h3 className="font-display text-2xl font-semibold text-white sm:text-3xl">
                  Cross-Device Experience
                </h3>
                <p className="text-base leading-7 text-slate-300">
                  One consistent intelligence layer architected separately for desktop precision and
                  mobile portability — built on native platform APIs rather than heavy browser
                  wrappers.
                </p>

                <div className="space-y-5 border-t border-white/10 pt-5 text-sm">
                  <div>
                    <p className="font-medium text-white">Windows Desktop</p>
                    <p className="mt-1 leading-6 text-slate-400">
                      C# and .NET with WinUI 3, Windows Graphics Capture for authorised screen
                      regions, and Windows UI Automation for supported controls.
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-white">Android Mobile</p>
                    <p className="mt-1 leading-6 text-slate-400">
                      Kotlin and Jetpack Compose with user-granted MediaProjection sharing, floating
                      overlay controls, and local Room persistence.
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#050a14]">
                  {!deviceImgError && (
                    <img
                      src={CROSS_DEVICE_IMAGE}
                      alt="Matte obsidian laptop and smartphone representing the planned CONAN NEURO cross-device experience"
                      referrerPolicy="no-referrer"
                      onError={() => setDeviceImgError(true)}
                      className="h-full w-full object-cover object-center"
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#010205]/75 via-transparent to-transparent"
                  />
                  <div className="absolute right-4 bottom-3 left-4 flex items-center justify-between text-xs text-slate-300">
                    <span>Concept visual · Native hardware companion</span>
                    <span>Windows · Android</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 06. Privacy & User Control */}
            <div className="mt-20 border-t border-white/10 pt-12">
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <div className="flex items-center gap-2.5 text-cyan-300/90">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                    <span className="font-mono-tabular text-sm">06</span>
                  </div>
                  <h3 className="mt-3 font-display text-2xl font-semibold text-white sm:text-3xl">
                    Privacy and User Control
                  </h3>
                  <p className="mt-4 text-base leading-7 text-slate-300">
                    Screen and voice intelligence only works when trust is built into the system
                    architecture from the start.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-x-8 gap-y-6 text-sm sm:grid-cols-2 lg:col-span-7">
                  <div>
                    <p className="font-medium text-white">Permission-based screen access</p>
                    <p className="mt-1.5 leading-6 text-slate-400">
                      NEURO captures only the active window or region you authorise — never hidden
                      background screenshots.
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-white">Clear microphone state</p>
                    <p className="mt-1.5 leading-6 text-slate-400">
                      Continuous silent recording is off by default, with unmistakable active and
                      muted indicators.
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-white">Zero exposed API keys</p>
                    <p className="mt-1.5 leading-6 text-slate-400">
                      All AI model credentials stay strictly server-side inside the CONAN backend,
                      never inside frontend code, EXEs, or APKs.
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-white">DPDP Act 2023 alignment</p>
                    <p className="mt-1.5 leading-6 text-slate-400">
                      Follows the same Indian Digital Personal Data Protection principles used
                      across{' '}
                      <button
                        type="button"
                        onClick={() => onNavigatePage('dpdp-compliance')}
                        className="text-slate-200 underline underline-offset-4 hover:text-white"
                      >
                        CONAN AI
                      </button>
                      .
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Hybrid Intelligence Architecture & Roadmap */}
        <section
          id="architecture"
          className="scroll-mt-20 border-b border-white/10 bg-[#02050c] py-20 lg:py-24"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="flex items-center gap-2 text-xs font-medium tracking-[0.2em] text-cyan-300/90 uppercase">
                  <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hybrid intelligence routing</span>
                </p>
                <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-white">
                  Right layer for every request.
                </h2>
              </div>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-8 border-t border-white/10 pt-8 md:grid-cols-3">
              {ROUTING_TIERS.map((tier) => (
                <div key={tier.label} className="space-y-2.5">
                  <p className="font-mono-tabular text-xs text-cyan-300/80 uppercase">
                    {tier.label}
                  </p>
                  <h3 className="font-display text-lg font-medium text-white">{tier.title}</h3>
                  <p className="text-sm leading-6 text-slate-400">{tier.description}</p>
                </div>
              ))}
            </div>

            {/* Development Roadmap */}
            <div className="mt-20">
              <h2 className="font-display text-2xl font-semibold text-white sm:text-3xl">
                Development Roadmap
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                CONAN NEURO is being developed in clear engineering stages. Native binaries will be
                published only after signed testing and security checks are complete.
              </p>

              <div className="mt-8 divide-y divide-white/10 border-t border-b border-white/10">
                {ROADMAP_PHASES.map((item) => (
                  <div
                    key={item.phase}
                    className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:items-baseline sm:gap-6"
                  >
                    <span className="font-mono-tabular text-xs text-slate-400 sm:col-span-2">
                      {item.phase}
                    </span>
                    <span className="font-display text-base font-medium text-white sm:col-span-3">
                      {item.title}
                    </span>
                    <span
                      className={`text-xs font-medium sm:col-span-2 ${
                        item.status === 'Active' ? 'text-cyan-300' : 'text-slate-500'
                      }`}
                    >
                      {item.status}
                    </span>
                    <p className="text-sm leading-6 text-slate-400 sm:col-span-5">{item.scope}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Download Centre */}
        <section
          id="downloads"
          className="scroll-mt-20 border-b border-white/10 bg-[#010205] py-20 lg:py-28"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium tracking-[0.2em] text-cyan-300/90 uppercase">
                Download Centre
              </p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                Native installers coming soon.
              </h2>
              <p className="mt-3 text-base leading-7 text-slate-400">
                We do not publish placeholder executables or unverified APKs. Signed Windows and
                Android builds will appear here once Phase 2 and Phase 5 are ready for testing.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-2">
              {/* Windows Card */}
              <article
                id="windows-download"
                className="scroll-mt-24 flex flex-col justify-between rounded-2xl border border-white/12 bg-[#071020]/70 p-7 sm:p-9"
              >
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <Monitor className="h-6 w-6 text-cyan-300" aria-hidden="true" />
                      <h3 className="mt-4 font-display text-2xl font-semibold text-white">
                        CONAN NEURO for Windows
                      </h3>
                    </div>
                  </div>

                  <p className="text-xs font-semibold tracking-[0.16em] text-cyan-300 uppercase">
                    Coming soon — Development in progress
                  </p>

                  <dl className="space-y-3 border-t border-white/10 pt-5 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-400">Planned target</dt>
                      <dd className="text-right text-slate-200">v0.1.0 Preview</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-400">Operating system</dt>
                      <dd className="text-right text-slate-200">Windows 10 (21H2+) or Windows 11</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-400">Architecture &amp; memory</dt>
                      <dd className="text-right text-slate-200">64-bit · 4 GB RAM minimum</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-400">Installer format</dt>
                      <dd className="text-right text-slate-200">Signed WinUI 3 package (planned)</dd>
                    </div>
                  </dl>

                  <div className="space-y-2 border-t border-white/10 pt-5 text-sm text-slate-400">
                    <p className="font-medium text-slate-200">Planned initial capabilities</p>
                    <p>
                      Compact floating edge notch, authorised region capture via Windows Graphics
                      Capture, voice &amp; text prompts, and English/Hindi/Hinglish explanations.
                    </p>
                  </div>
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-white/10 pt-6">
                  <button
                    type="button"
                    disabled
                    className="inline-flex min-h-[44px] cursor-not-allowed items-center rounded-xl border border-white/12 bg-white/5 px-5 text-sm font-medium text-slate-400"
                  >
                    Installer not yet released
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenLiveLearn}
                    className="text-sm text-cyan-300 underline underline-offset-4 hover:text-white"
                  >
                    Try web tutor instead
                  </button>
                </div>
              </article>

              {/* Android Card */}
              <article
                id="android-download"
                className="scroll-mt-24 flex flex-col justify-between rounded-2xl border border-white/12 bg-[#071020]/70 p-7 sm:p-9"
              >
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <Smartphone className="h-6 w-6 text-cyan-300" aria-hidden="true" />
                      <h3 className="mt-4 font-display text-2xl font-semibold text-white">
                        CONAN NEURO for Android
                      </h3>
                    </div>
                  </div>

                  <p className="text-xs font-semibold tracking-[0.16em] text-cyan-300 uppercase">
                    Source project ready · Signed APK build required
                  </p>

                  <dl className="space-y-3 border-t border-white/10 pt-5 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-400">Package ID</dt>
                      <dd className="text-right font-mono-tabular text-slate-200">com.conan.neuro</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-400">Operating system</dt>
                      <dd className="text-right text-slate-200">Android 10 (API 29) or later</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-400">Required permissions</dt>
                      <dd className="text-right text-slate-200">Overlay &amp; MediaProjection (opt-in)</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-400">Stack</dt>
                      <dd className="text-right text-slate-200">Kotlin · Jetpack Compose · Hilt · Room</dd>
                    </div>
                  </dl>

                  <div className="space-y-2 border-t border-white/10 pt-5 text-sm text-slate-400">
                    <p className="font-medium text-slate-200">Included native source project</p>
                    <p>
                      Complete 16-screen native Android project in{' '}
                      <span className="font-mono-tabular text-slate-200">/android-neuro/</span> with
                      voice, floating bubble, MediaProjection screen capture, native PDF viewer,
                      DPDP privacy controls, and a GitHub Actions APK workflow. Compile with
                      Android Studio or CI to generate a signed APK.
                    </p>
                  </div>
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-white/10 pt-6">
                  <button
                    type="button"
                    disabled
                    className="inline-flex min-h-[44px] cursor-not-allowed items-center rounded-xl border border-white/12 bg-white/5 px-5 text-sm font-medium text-slate-400"
                  >
                    Signed APK not yet uploaded
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('contact')}
                    className="text-sm text-slate-300 underline underline-offset-4 hover:text-white"
                  >
                    Contact team
                  </button>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Honest FAQ */}
        <section className="border-b border-white/10 bg-[#02050c] py-20 lg:py-24">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <h2 className="font-display text-2xl font-semibold text-white sm:text-3xl">
              Frequently Asked Questions
            </h2>
            <dl className="mt-10 divide-y divide-white/10 border-t border-b border-white/10">
              {NEURO_FAQS.map((item) => (
                <div key={item.question} className="py-6">
                  <dt className="font-display text-base font-medium text-white sm:text-lg">
                    {item.question}
                  </dt>
                  <dd className="mt-2.5 text-sm leading-7 text-slate-400 sm:text-base">
                    {item.answer}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Closing Vision Band */}
        <section className="bg-[#010205] py-24 lg:py-32">
          <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
            <Sparkles className="mx-auto h-5 w-5 text-cyan-300/80" aria-hidden="true" />
            <h2 className="mt-6 font-display text-3xl font-semibold tracking-tight text-white sm:text-5xl">
              One intelligence. Every screen. Every device.
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-slate-400">
              While native CONAN NEURO apps are built, you can start studying, uploading PDFs, and
              asking questions in English, Hindi, or Hinglish on the live web platform today.
            </p>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-white px-6 py-2.5 text-sm font-semibold text-[#02050c] transition-colors hover:bg-cyan-100"
              >
                <span>Open CONAN AI</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleOpenLiveLearn}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/20 px-6 py-2.5 text-sm font-medium text-white transition-colors hover:border-cyan-400/50 hover:text-cyan-100"
              >
                <span>Explore Tutor Display Mode</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <ConanSiteFooter
        onNavigatePage={onNavigatePage}
        onNavigateHomeSection={onNavigateHomeSection}
        onOpenWorkspace={onOpenWorkspace}
      />
    </div>
  );
}
