import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Atom,
  BookOpen,
  ChevronRight,
  Compass,
  Download,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  Globe2,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { PYQ_SUBJECT_CARDS, slugToPyqSubjectName } from '../data/pyqCatalog';
import { trackPyqPaperDownload } from '../lib/analytics';
import { fetchPublishedPyqPapers } from '../lib/firebase';
import { getPyqSubjectPath, getSubjectPath, getTestSkillPath } from '../lib/seo';
import type {
  PyqExamType,
  PyqPaperRecord,
  PyqSubjectSlug,
  SubjectId,
} from '../types/studyverse';

interface PyqBankPageProps {
  activeSubjectSlug: PyqSubjectSlug | null;
  isAdmin: boolean;
  onNavigateHome: () => void;
  onNavigatePyqHub: () => void;
  onNavigatePyqSubject: (slug: PyqSubjectSlug) => void;
  onNavigateSubject?: (subjectId: SubjectId) => void;
  onNavigateTestSkill: (subjectId?: SubjectId) => void;
  onNavigateAdminPyq: () => void;
}

function SubjectGlyph({ slug, className }: { slug: PyqSubjectSlug; className?: string }) {
  if (slug === 'science') return <Atom className={className} aria-hidden="true" />;
  if (slug === 'mathematics') return <Compass className={className} aria-hidden="true" />;
  return <Globe2 className={className} aria-hidden="true" />;
}

const EXAM_TYPES: Array<'ALL' | PyqExamType> = [
  'ALL',
  'Main Board',
  'Compartment',
  'Sample Paper',
];

export const PyqBankPage = memo(function PyqBankPage({
  activeSubjectSlug,
  isAdmin,
  onNavigateHome,
  onNavigatePyqHub,
  onNavigatePyqSubject,
  onNavigateSubject,
  onNavigateTestSkill,
  onNavigateAdminPyq,
}: PyqBankPageProps) {
  const [papers, setPapers] = useState<PyqPaperRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedYear, setSelectedYear] = useState<number | 'ALL'>('ALL');
  const [selectedExamType, setSelectedExamType] = useState<'ALL' | PyqExamType>('ALL');
  const [selectedMathStream, setSelectedMathStream] = useState<'ALL' | 'Standard' | 'Basic'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const loadPapers = useCallback(async (force = false) => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchPublishedPyqPapers(force);
      setPapers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load PYQ papers right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPapers(false);
  }, [loadPapers]);

  // Reset subject-specific filters when changing subject view
  useEffect(() => {
    setSelectedYear('ALL');
    setSelectedExamType('ALL');
    setSelectedMathStream('ALL');
    setSearchQuery('');
  }, [activeSubjectSlug]);

  const countsBySubject = useMemo(() => {
    const counts: Record<PyqSubjectSlug, number> = {
      science: 0,
      mathematics: 0,
      'social-science': 0,
    };
    papers.forEach((p) => {
      if (p.isPublished && p.isVerified && p.subjectSlug in counts) {
        counts[p.subjectSlug] += 1;
      }
    });
    return counts;
  }, [papers]);

  const subjectPapers = useMemo(() => {
    if (!activeSubjectSlug) return [];
    return papers.filter(
      (p) => p.subjectSlug === activeSubjectSlug && p.isPublished && p.isVerified,
    );
  }, [papers, activeSubjectSlug]);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>();
    subjectPapers.forEach((p) => yrs.add(p.year));
    return Array.from(yrs).sort((a, b) => b - a);
  }, [subjectPapers]);

  const filteredPapers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjectPapers.filter((p) => {
      if (selectedYear !== 'ALL' && p.year !== selectedYear) return false;
      if (selectedExamType !== 'ALL' && p.examinationType !== selectedExamType) return false;
      if (
        activeSubjectSlug === 'mathematics' &&
        selectedMathStream !== 'ALL' &&
        p.mathematicsType !== selectedMathStream
      ) {
        return false;
      }
      if (q) {
        const hay = `${p.year} ${p.subject} ${p.examinationType} ${p.paperSet} ${p.mathematicsType || ''} ${p.sourceAttribution}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    subjectPapers,
    selectedYear,
    selectedExamType,
    selectedMathStream,
    searchQuery,
    activeSubjectSlug,
  ]);

  const resetFilters = () => {
    setSelectedYear('ALL');
    setSelectedExamType('ALL');
    setSelectedMathStream('ALL');
    setSearchQuery('');
  };

  // ================= VIEW 1: /pyq-bank DASHBOARD =================
  if (!activeSubjectSlug) {
    return (
      <section className="mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-8">
        <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-1.5 text-xs text-slate-400">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigateHome();
            }}
            className="hover:text-[#e5c158]"
          >
            Home
          </a>
          <ChevronRight className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
          <span aria-current="page" className="font-medium text-[#f4f1ea]">
            10 Years PYQ Bank
          </span>
        </nav>

        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-7">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold tracking-[0.22em] text-[#e5c158]">
              CBSE CLASS 10 · 2017–2026 QUESTION PAPERS
            </p>
            <h1 className="font-display mt-2 text-3xl font-semibold text-[#f4f1ea] sm:text-5xl">
              10 Years PYQ Bank
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Select a Class 10 subject below to browse verified CBSE Main Board Question Papers,
              Compartment papers, and Official Sample Question Papers with Marking Schemes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-[#0a0d16] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#e5c158]/50 hover:text-[#e5c158]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Home</span>
            </a>

            {isAdmin && (
              <a
                href="/admin/pyq"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateAdminPyq();
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078]"
              >
                <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Admin PYQ Manager</span>
              </a>
            )}
          </div>
        </div>

        {/* Source Attribution & Copyright Notice */}
        <div className="mt-6 flex flex-col gap-2 rounded-2xl border border-white/10 bg-[#080b13] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs text-slate-300">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#e5c158]" aria-hidden="true" />
            <span>
              Copyright-compliant archive: papers open directly from official{' '}
              <strong className="text-[#f4f1ea]">cbse.gov.in</strong> /{' '}
              <strong className="text-[#f4f1ea]">cbseacademic.nic.in</strong> portals or StudyVerse
              Admin-authorized PDFs.
            </span>
          </div>
          <span className="font-mono-tabular shrink-0 text-xs text-slate-400">
            {loading ? 'Loading papers...' : `${papers.length} Verified Entries`}
          </span>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-4 text-xs text-rose-200"
          >
            <span className="inline-flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>{error}</span>
            </span>
            <button
              type="button"
              onClick={() => void loadPapers(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 px-3 py-1.5 font-semibold text-rose-100 hover:bg-rose-900/40"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* 3 Major Subject Cards */}
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {PYQ_SUBJECT_CARDS.map((card, idx) => {
            const count = countsBySubject[card.slug];
            return (
              <motion.a
                key={card.slug}
                href={getPyqSubjectPath(card.slug)}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePyqSubject(card.slug);
                }}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: idx * 0.06 }}
                className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-[#080b13] p-6 transition-colors hover:border-[#e5c158]/60"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-white/15 bg-[#05070d]"
                      style={{ color: card.accentHex }}
                    >
                      <SubjectGlyph slug={card.slug} className="h-5 w-5" />
                    </span>
                    <span className="font-mono-tabular rounded-lg border border-white/10 bg-[#05070d] px-2.5 py-1 text-[11px] text-slate-300">
                      {card.codeLabel}
                    </span>
                  </div>

                  <h2 className="font-display mt-5 text-3xl font-semibold text-[#f4f1ea]">
                    {card.upperName}
                  </h2>

                  <p className="mt-2 text-xs leading-relaxed text-slate-400 sm:text-sm">
                    {card.description}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4">
                  <span className="font-mono-tabular text-xs text-slate-300">
                    {loading ? 'Counting...' : `${count} Available Papers`}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#e5c158]">
                    <span>Explore</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </motion.a>
            );
          })}
        </div>

        {/* Cross-Link to Interactive Test Skill PYQ Quizzes */}
        <div className="mt-8 flex flex-col gap-4 rounded-2xl border border-[#e5c158]/35 bg-[#080b13] p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.18em] text-[#e5c158]">
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PRACTICE INTERACTIVELY (+5 XP / ANSWER)</span>
            </p>
            <h2 className="font-display mt-1 text-2xl font-semibold text-[#f4f1ea]">
              Ready to Test Your Skill on Chapter-Wise PYQs?
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Try our Top 20 PYQs across every Class 10 chapter with instant mistake explanations.
            </p>
          </div>
          <a
            href="/test-skill"
            onClick={(e) => {
              e.preventDefault();
              onNavigateTestSkill('maths');
            }}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-[#e5c158] px-5 py-2.5 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078]"
          >
            <span>Open Test Skill Quizzes</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </section>
    );
  }

  // ================= VIEW 2: /pyq-bank/:subject LIBRARY =================
  const activeSubjectCard = PYQ_SUBJECT_CARDS.find((c) => c.slug === activeSubjectSlug)!;
  const activeSubjectName = slugToPyqSubjectName(activeSubjectSlug);

  return (
    <section className="mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-8">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigateHome();
          }}
          className="hover:text-[#e5c158]"
        >
          Home
        </a>
        <ChevronRight className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
        <a
          href="/pyq-bank"
          onClick={(e) => {
            e.preventDefault();
            onNavigatePyqHub();
          }}
          className="hover:text-[#e5c158]"
        >
          10 Years PYQ Bank
        </a>
        <ChevronRight className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
        <span aria-current="page" className="font-medium text-[#f4f1ea]">
          {activeSubjectName}
        </span>
      </nav>

      {/* Top Header & Subject Switcher */}
      <div className="flex flex-col gap-4 border-b border-white/10 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-[0.22em] text-[#e5c158]">
            {activeSubjectCard.codeLabel.toUpperCase()} · CLASS 10 ARCHIVE
          </p>
          <h1 className="font-display mt-2 text-3xl font-semibold text-[#f4f1ea] sm:text-5xl">
            {activeSubjectName} — 10 Years PYQ Papers
          </h1>
          <p className="mt-2 max-w-2xl text-xs leading-relaxed text-slate-400 sm:text-sm">
            {activeSubjectCard.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {PYQ_SUBJECT_CARDS.map((card) => {
            const selected = card.slug === activeSubjectSlug;
            return (
              <a
                key={card.slug}
                href={getPyqSubjectPath(card.slug)}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePyqSubject(card.slug);
                }}
                aria-current={selected ? 'page' : undefined}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  selected
                    ? 'border-[#e5c158] bg-[#e5c158] text-[#05070d]'
                    : 'border-white/15 bg-[#0a0d16] text-slate-300 hover:border-[#e5c158]/50 hover:text-[#e5c158]'
                }`}
              >
                <SubjectGlyph slug={card.slug} className="h-3.5 w-3.5" />
                <span>{card.name}</span>
              </a>
            );
          })}
          {(() => {
            const mappedSubjectId: SubjectId =
              activeSubjectSlug === 'mathematics' ? 'maths' : activeSubjectSlug;
            return (
              <>
                {onNavigateSubject && (
                  <a
                    href={getSubjectPath(mappedSubjectId)}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigateSubject(mappedSubjectId);
                    }}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#0a0d16] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-[#e5c158]/50 hover:text-[#e5c158]"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                    <span>{activeSubjectCard.name} Notes</span>
                  </a>
                )}
                <a
                  href={getTestSkillPath(mappedSubjectId)}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateTestSkill(mappedSubjectId);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#e5c158] px-3.5 py-2 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078]"
                >
                  <Target className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Test Skill Quizzes</span>
                </a>
              </>
            );
          })()}
          {isAdmin && (
            <a
              href="/admin/pyq"
              onClick={(e) => {
                e.preventDefault();
                onNavigateAdminPyq();
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#e5c158]/40 bg-[#0a0d16] px-3.5 py-2 text-xs font-semibold text-[#e5c158] hover:bg-[#e5c158]/10"
            >
              <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Manage</span>
            </a>
          )}
        </div>
      </div>

      {/* Filters & Search Bar */}
      <div className="mt-6 grid grid-cols-1 gap-3 rounded-2xl border border-white/10 bg-[#080b13] p-4 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${activeSubjectName} papers by year, set, or type...`}
            aria-label={`Search ${activeSubjectName} question papers`}
            className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#05070d] pl-9 pr-3 text-sm text-[#f4f1ea] placeholder:text-slate-500 focus:border-[#e5c158] focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <label htmlFor="pyq-year-filter" className="sr-only">
            Filter by Year
          </label>
          <select
            id="pyq-year-filter"
            value={selectedYear}
            onChange={(e) =>
              setSelectedYear(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
            }
            className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-xs font-medium text-[#f4f1ea] focus:border-[#e5c158] focus:outline-none"
          >
            <option value="ALL">All Years (2017–2026)</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr} Examination
              </option>
            ))}
          </select>
        </div>

        <div className={activeSubjectSlug === 'mathematics' ? 'md:col-span-3' : 'md:col-span-5'}>
          <label htmlFor="pyq-examtype-filter" className="sr-only">
            Filter by Examination Type
          </label>
          <select
            id="pyq-examtype-filter"
            value={selectedExamType}
            onChange={(e) => setSelectedExamType(e.target.value as 'ALL' | PyqExamType)}
            className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-xs font-medium text-[#f4f1ea] focus:border-[#e5c158] focus:outline-none"
          >
            {EXAM_TYPES.map((t) => (
              <option key={t} value={t}>
                {t === 'ALL' ? 'All Exam Types (Board / Comptt / SQP)' : t}
              </option>
            ))}
          </select>
        </div>

        {activeSubjectSlug === 'mathematics' && (
          <div className="md:col-span-2">
            <label htmlFor="pyq-math-stream" className="sr-only">
              Filter by Mathematics Standard or Basic
            </label>
            <select
              id="pyq-math-stream"
              value={selectedMathStream}
              onChange={(e) =>
                setSelectedMathStream(e.target.value as 'ALL' | 'Standard' | 'Basic')
              }
              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-xs font-medium text-[#f4f1ea] focus:border-[#e5c158] focus:outline-none"
            >
              <option value="ALL">Standard &amp; Basic</option>
              <option value="Standard">Standard (041)</option>
              <option value="Basic">Basic (241)</option>
            </select>
          </div>
        )}
      </div>

      {/* Availability Summary */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span className="font-mono-tabular">
          Showing <strong className="text-[#f4f1ea]">{filteredPapers.length}</strong> of{' '}
          {subjectPapers.length} verified {activeSubjectName} papers
        </span>
        {(selectedYear !== 'ALL' ||
          selectedExamType !== 'ALL' ||
          selectedMathStream !== 'ALL' ||
          searchQuery.trim() !== '') && (
          <button
            type="button"
            onClick={resetFilters}
            className="font-semibold text-[#e5c158] hover:underline"
          >
            Clear Filters
          </button>
        )}
      </div>

      {/* Loading Skeleton State */}
      {loading && (
        <div className="mt-6 space-y-3" aria-busy="true" aria-label="Loading question papers">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse rounded-2xl border border-white/10 bg-[#080b13]"
            />
          ))}
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div
          role="alert"
          className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-5 text-xs text-rose-200"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadPapers(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-rose-400/50 px-3 py-1.5 font-semibold"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry Load</span>
          </button>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && filteredPapers.length === 0 && (
        <div className="mt-6 rounded-2xl border border-white/10 bg-[#080b13] p-8 text-center">
          <p className="font-display text-2xl font-semibold text-[#f4f1ea]">
            No Verified Papers Match These Filters
          </p>
          <p className="mt-2 text-xs text-slate-400">
            We only publish officially verified CBSE portal archives or Admin-authorized PDFs—never
            unverified or unavailable placeholders.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#e5c158] px-5 py-2 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078]"
          >
            <span>Reset Filters</span>
          </button>
        </div>
      )}

      {/* Papers List */}
      {!loading && !error && filteredPapers.length > 0 && (
        <div className="mt-6 space-y-3">
          {filteredPapers.map((paper) => {
            const lowerUrl = paper.downloadUrl.toLowerCase();
            const isZipArchive =
              paper.downloadType === 'official_link' && lowerUrl.endsWith('.zip');
            const isStoragePdf = paper.downloadType === 'storage_pdf';
            const fastPdfHref = isStoragePdf
              ? paper.downloadUrl
              : `/api/pyq/fast-pdf?url=${encodeURIComponent(paper.downloadUrl)}&stream=${encodeURIComponent((paper.mathematicsType || '').toLowerCase())}&name=${encodeURIComponent(`${paper.id}.pdf`)}`;
            const fastMsHref = paper.markingSchemeUrl
              ? paper.markingSchemeUrl.includes('firebasestorage')
                ? paper.markingSchemeUrl
                : `/api/pyq/fast-pdf?url=${encodeURIComponent(paper.markingSchemeUrl)}&name=${encodeURIComponent(`${paper.id}-marking-scheme.pdf`)}`
              : null;

            return (
              <div
                key={paper.id}
                className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#080b13] p-5 transition-colors hover:border-[#e5c158]/40 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tabular rounded-md border border-[#e5c158]/40 bg-[#e5c158]/10 px-2.5 py-0.5 text-xs font-semibold text-[#e5c158]">
                      {paper.year}
                    </span>
                    <span className="rounded-md border border-white/15 bg-[#05070d] px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
                      {paper.examinationType}
                    </span>
                    {paper.mathematicsType && (
                      <span className="rounded-md border border-sky-400/35 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-medium text-sky-300">
                        Maths {paper.mathematicsType}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-300">
                      <FileCheck2 className="h-3 w-3" aria-hidden="true" />
                      <span>{isZipArchive ? 'Fast PDF Ready' : 'Verified Available'}</span>
                    </span>
                  </div>

                  <h2 className="mt-2.5 text-base font-semibold text-[#f4f1ea] sm:text-lg">
                    Class 10 {paper.subject} ({paper.year}) — {paper.paperSet}
                  </h2>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                    <span className="font-mono-tabular">
                      {isZipArchive ? `~1–3 MB Fast PDF (Full Bundle: ${paper.fileSize})` : paper.fileSize}
                    </span>
                    <span>
                      Source:{' '}
                      <a
                        href={paper.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-slate-300 underline-offset-4 hover:text-[#e5c158] hover:underline"
                      >
                        {paper.sourceAttribution}
                      </a>
                    </span>
                  </div>
                </div>

                {/* Desktop & Android Safe Fast PDF + Official Source Actions */}
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {fastMsHref && (
                    <a
                      href={fastMsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        trackPyqPaperDownload(
                          paper.subjectSlug,
                          paper.year,
                          `${paper.examinationType} Marking Scheme`,
                        )
                      }
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#05070d] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#e5c158]/60 hover:text-[#e5c158]"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                      <span>Marking Scheme</span>
                    </a>
                  )}

                  {isZipArchive && (
                    <a
                      href={paper.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        trackPyqPaperDownload(
                          paper.subjectSlug,
                          paper.year,
                          `${paper.examinationType} Full ZIP`,
                        )
                      }
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#05070d] px-3.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-[#e5c158]/50 hover:text-[#e5c158]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                      <span>Full ZIP ({paper.fileSize})</span>
                    </a>
                  )}

                  <a
                    href={fastPdfHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    download={isStoragePdf ? `${paper.id}.pdf` : undefined}
                    onClick={() =>
                      trackPyqPaperDownload(paper.subjectSlug, paper.year, paper.examinationType)
                    }
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isZipArchive ? 'Fast Set-1 PDF' : 'Open / Download PDF'}</span>
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
});
