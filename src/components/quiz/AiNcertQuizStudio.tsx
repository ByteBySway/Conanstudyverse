import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Loader2,
  Play,
  PlusCircle,
  Search,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  fetchAiQuizQuota,
  fetchNcertSyllabusMap,
  generateAndSaveStudentAiQuiz,
} from '../../lib/quizClient';
import {
  AI_QUIZ_QUESTION_STYLES,
  QUIZ_CATEGORIES,
  QUIZ_CLASS_LEVELS,
  QUIZ_DIFFICULTIES,
  SUBJECTS_BY_CLASS,
  type AiQuizQuestionStyle,
  type AiQuizQuotaInfo,
  type NcertSyllabusByClass,
  type QuizCategory,
  type QuizClassLevel,
  type QuizDefinition,
  type QuizDifficulty,
} from '../../types/quiz';

interface AiNcertQuizStudioProps {
  user: User;
  preferredClass: QuizClassLevel;
  preferredSubject: string;
  existingTitles: string[];
  existingQuestions?: string[];
  /** When true, renders the full interactive chapter picker & Board PYQ / NCERT layout */
  expanded?: boolean;
  onQuizCreated: (quiz: QuizDefinition, launchImmediately: boolean) => void;
}

const QUESTION_COUNT_OPTIONS = [5, 7, 10] as const;

interface StoredAiQuizPrefs {
  classLevel: QuizClassLevel;
  subject: string;
  chapter: string;
  difficulty: QuizDifficulty;
  category: QuizCategory;
  questionStyle: AiQuizQuestionStyle;
  questionCount: number;
}

function loadSavedPrefs(uid: string): Partial<StoredAiQuizPrefs> | null {
  try {
    const raw = window.localStorage.getItem(`conan_ai_quiz_prefs_${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAiQuizPrefs>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function savePrefs(uid: string, prefs: StoredAiQuizPrefs) {
  try {
    window.localStorage.setItem(`conan_ai_quiz_prefs_${uid}`, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function AiNcertQuizStudio({
  user,
  preferredClass,
  preferredSubject,
  existingTitles,
  existingQuestions = [],
  expanded = false,
  onQuizCreated,
}: AiNcertQuizStudioProps) {
  const savedPrefs = useMemo(() => loadSavedPrefs(user.uid), [user.uid]);

  const initialClass: QuizClassLevel =
    savedPrefs?.classLevel && QUIZ_CLASS_LEVELS.includes(savedPrefs.classLevel)
      ? savedPrefs.classLevel
      : preferredClass || 'Class 10';

  const initialSubject = (() => {
    const subjects = SUBJECTS_BY_CLASS[initialClass] || ['Maths', 'Science'];
    if (preferredSubject !== 'ALL' && subjects.includes(preferredSubject)) {
      return preferredSubject;
    }
    if (savedPrefs?.subject && subjects.includes(savedPrefs.subject)) {
      return savedPrefs.subject;
    }
    return subjects.includes('Science') ? 'Science' : subjects[0] || 'Maths';
  })();

  const [syllabusByClass, setSyllabusByClass] = useState<NcertSyllabusByClass | null>(null);
  const [syllabusTag, setSyllabusTag] = useState('NCERT New Syllabus (2025–26 Rationalised)');
  const [quota, setQuota] = useState<AiQuizQuotaInfo | null>(null);

  const [classLevel, setClassLevel] = useState<QuizClassLevel>(initialClass);
  const [subject, setSubject] = useState<string>(initialSubject);
  const [chapter, setChapter] = useState<string>(savedPrefs?.chapter || '');
  const [chapterSearch, setChapterSearch] = useState<string>('');
  const [difficulty, setDifficulty] = useState<QuizDifficulty>(
    savedPrefs?.difficulty && QUIZ_DIFFICULTIES.includes(savedPrefs.difficulty)
      ? savedPrefs.difficulty
      : 'Medium',
  );
  const [category, setCategory] = useState<QuizCategory>(
    savedPrefs?.category && QUIZ_CATEGORIES.includes(savedPrefs.category)
      ? savedPrefs.category
      : 'Chapter-wise Quiz',
  );
  const [questionStyle, setQuestionStyle] = useState<AiQuizQuestionStyle>(
    savedPrefs?.questionStyle || 'conceptual',
  );
  const [questionCount, setQuestionCount] = useState<number>(
    savedPrefs?.questionCount && [5, 7, 10].includes(savedPrefs.questionCount)
      ? savedPrefs.questionCount
      : 5,
  );
  const [customFocus, setCustomFocus] = useState<string>('');
  const [includePyq, setIncludePyq] = useState<boolean>(
    initialClass === 'Class 10' || initialClass === 'Class 12',
  );

  const [generatingMode, setGeneratingMode] = useState<'start' | 'library' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const isBoardClass = classLevel === 'Class 10' || classLevel === 'Class 12';

  // Persist student preferences whenever they change subject, chapter, style, or class
  useEffect(() => {
    savePrefs(user.uid, {
      classLevel,
      subject,
      chapter,
      difficulty,
      category,
      questionStyle,
      questionCount,
    });
  }, [category, chapter, classLevel, difficulty, questionCount, questionStyle, subject, user.uid]);

  // Sync when student explicitly changes library filters in compact mode
  useEffect(() => {
    if (expanded) return;
    setClassLevel(preferredClass);
    const subjectsForClass = SUBJECTS_BY_CLASS[preferredClass];
    if (preferredSubject !== 'ALL' && subjectsForClass.includes(preferredSubject)) {
      setSubject(preferredSubject);
      setChapter('');
    }
  }, [expanded, preferredClass, preferredSubject]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchNcertSyllabusMap().catch(() => null),
      fetchAiQuizQuota(user).catch(() => null),
    ]).then(([syl, q]) => {
      if (!active) return;
      if (syl) {
        setSyllabusByClass(syl.syllabusByClass);
        setSyllabusTag(syl.syllabusTag);
      }
      if (q) setQuota(q);
    });
    return () => {
      active = false;
    };
  }, [user]);

  const subjectsForSelectedClass = useMemo(
    () => SUBJECTS_BY_CLASS[classLevel] || ['Maths', 'Science'],
    [classLevel],
  );

  const chaptersForSelectedSubject = useMemo(() => {
    if (!syllabusByClass) return [];
    return syllabusByClass[classLevel]?.[subject] || [];
  }, [classLevel, subject, syllabusByClass]);

  const visibleChapters = useMemo(() => {
    const q = chapterSearch.trim().toLowerCase();
    if (!q) return chaptersForSelectedSubject;
    return chaptersForSelectedSubject.filter((ch) => ch.toLowerCase().includes(q));
  }, [chapterSearch, chaptersForSelectedSubject]);

  const handleClassChange = (nextClass: QuizClassLevel) => {
    setClassLevel(nextClass);
    setIncludePyq(nextClass === 'Class 10' || nextClass === 'Class 12');
    const nextSubjects = SUBJECTS_BY_CLASS[nextClass];
    setSubject(nextSubjects.includes(subject) ? subject : nextSubjects[0] || 'Science');
    setChapter('');
    setChapterSearch('');
  };

  const handleSubjectSelect = (nextSubject: string) => {
    setSubject(nextSubject);
    setChapter('');
    setChapterSearch('');
  };

  const handleGenerate = async (launchImmediately: boolean) => {
    if (generatingMode) return;
    setGeneratingMode(launchImmediately ? 'start' : 'library');
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const freshSeed = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const result = await generateAndSaveStudentAiQuiz(user, {
        classLevel,
        subject,
        chapter: chapter || undefined,
        difficulty,
        category,
        questionStyle,
        questionCount,
        customFocus: customFocus.trim() || undefined,
        includePyq: isBoardClass ? includePyq : questionStyle === 'board_pyq',
        avoidTitles: existingTitles.slice(0, 12),
        avoidQuestions: existingQuestions.slice(0, 20),
        freshSeed,
      });
      setQuota({
        dailyLimit: result.dailyLimit,
        usedToday: result.usedToday,
        remainingDailyGenerations: result.remainingDailyGenerations,
      });
      setSuccessMsg(
        `Created fresh set "${result.quiz.title}" (${result.quiz.questionCount} ${isBoardClass && includePyq ? 'Board PYQ + NCERT' : 'NCERT'} ${result.quiz.classLevel} MCQs) and saved it to your library.`,
      );
      setCustomFocus('');
      onQuizCreated(result.quiz, launchImmediately);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to generate your NCERT quiz right now. Please try again.',
      );
    } finally {
      setGeneratingMode(null);
    }
  };

  const dailyLimitReached = quota !== null && quota.remainingDailyGenerations <= 0;

  return (
    <section className="rounded-2xl border border-emerald-400/25 bg-gradient-to-br from-[#0c1626] via-[#0a101f] to-[#121622] p-4 sm:p-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-emerald-300 uppercase">
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              AI NCERT MCQ Generator · {syllabusTag}
            </span>
            {isBoardClass ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-300/35 bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                <GraduationCap className="h-3 w-3" aria-hidden="true" />
                CBSE {classLevel} Board · PYQ Mode
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md border border-cyan-300/35 bg-cyan-400/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
                <BookOpen className="h-3 w-3" aria-hidden="true" />
                NCERT Chapter Analysis
              </span>
            )}
          </div>
          <h3 className="mt-1 font-display text-base font-bold text-white sm:text-lg">
            Fresh AI {classLevel} Quizzes — New Questions Every Time
          </h3>
          <p className="mt-0.5 text-xs text-slate-300">
            {isBoardClass
              ? `Every click generates brand-new questions on your exact chapter, blending recurring CBSE ${classLevel} Board PYQ patterns with rationalised NCERT mastery.`
              : `Every click analyzes your selected ${classLevel} subject & chapter to create brand-new NCERT questions, activities, and smart misconception checks.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isBoardClass && (
            <button
              type="button"
              disabled={Boolean(generatingMode)}
              onClick={() => setIncludePyq((prev) => !prev)}
              className={`rounded-xl border px-3 py-2 text-[11px] font-semibold transition-colors ${
                includePyq
                  ? 'border-amber-300/50 bg-amber-400/20 text-amber-100'
                  : 'border-white/15 bg-white/[0.04] text-slate-300 hover:text-white'
              }`}
            >
              {includePyq ? '✓ Board PYQs On' : 'Include Board PYQs'}
            </button>
          )}
          <div className="rounded-xl border border-amber-300/25 bg-black/30 px-3 py-2 text-right">
            <p className="text-[10px] text-slate-400 uppercase">Daily AI Quota</p>
            <p className="font-mono-tabular text-xs font-bold text-amber-200">
              {quota
                ? `${quota.remainingDailyGenerations} / ${quota.dailyLimit} left today`
                : '15 / 15 left today'}
            </p>
          </div>
        </div>
      </div>

      {/* Step 1: Quick Subject Preference Chips + Class Switcher */}
      <div className="mt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold tracking-wide text-slate-300 uppercase">
            1. Select {classLevel} Subject Preference
          </span>
          <div className="flex items-center gap-1.5">
            <label htmlFor="ai-quiz-class-select" className="text-[11px] text-slate-400">
              Class:
            </label>
            <select
              id="ai-quiz-class-select"
              value={classLevel}
              onChange={(e) => handleClassChange(e.target.value as QuizClassLevel)}
              disabled={Boolean(generatingMode)}
              className="rounded-lg border border-white/12 bg-[#060a14] px-2.5 py-1 text-xs font-medium text-white focus:border-emerald-400 focus:outline-none"
            >
              {QUIZ_CLASS_LEVELS.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {subjectsForSelectedClass.map((subj) => {
            const active = subject === subj;
            return (
              <button
                key={subj}
                type="button"
                disabled={Boolean(generatingMode)}
                onClick={() => handleSubjectSelect(subj)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100 shadow-[0_0_16px_rgba(16,185,129,0.16)]'
                    : 'border-white/10 bg-[#060a14] text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                {subj}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Chapter Preference Picker (Full Interactive List in Expanded Mode, Clean Dropdown in Compact Mode) */}
      <div className="mt-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold tracking-wide text-slate-300 uppercase">
            2. Choose NCERT {classLevel} {subject} Chapter ({chaptersForSelectedSubject.length} chapters)
          </span>
          {chapter && (
            <button
              type="button"
              onClick={() => setChapter('')}
              className="text-[11px] font-medium text-amber-300 hover:underline"
            >
              Clear chapter (Auto-pick)
            </button>
          )}
        </div>

        {expanded && chaptersForSelectedSubject.length > 0 ? (
          <div className="space-y-2 rounded-xl border border-white/10 bg-[#060a14]/90 p-3">
            {chaptersForSelectedSubject.length > 6 && (
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={chapterSearch}
                  onChange={(e) => setChapterSearch(e.target.value)}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={`Filter ${classLevel} ${subject} chapters...`}
                  className="conan-dark-input w-full rounded-lg border border-white/10 bg-[#0b101e] py-1.5 pr-3 pl-8 text-xs text-white caret-[#10b981] placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>
            )}

            <div className="grid max-h-52 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
              <button
                type="button"
                disabled={Boolean(generatingMode)}
                onClick={() => setChapter('')}
                className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                  chapter === ''
                    ? 'border-amber-300/55 bg-amber-400/15 font-semibold text-amber-100'
                    : 'border-white/8 bg-[#0b101e] text-slate-300 hover:border-white/20 hover:text-white'
                }`}
              >
                ✦ Auto-pick / Mixed {subject} Chapters
              </button>
              {visibleChapters.map((ch) => {
                const selected = chapter === ch;
                return (
                  <button
                    key={ch}
                    type="button"
                    disabled={Boolean(generatingMode)}
                    onClick={() => setChapter(ch)}
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      selected
                        ? 'border-emerald-400/60 bg-emerald-500/20 font-semibold text-emerald-100'
                        : 'border-white/8 bg-[#0b101e] text-slate-300 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    {ch}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <select
            value={chapter}
            onChange={(e) => setChapter(e.target.value)}
            disabled={Boolean(generatingMode)}
            aria-label="Select NCERT chapter"
            className="w-full rounded-xl border border-white/12 bg-[#060a14] px-3 py-2.5 text-xs text-white focus:border-emerald-400 focus:outline-none"
          >
            <option value="">Auto-pick Best NCERT {classLevel} {subject} Chapter</option>
            {chaptersForSelectedSubject.map((ch) => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Step 3: CBSE Board MCQ Pattern + Difficulty / Questions / Focus */}
      <div className="mt-4 space-y-2.5">
        <span className="block text-[11px] font-semibold tracking-wide text-slate-300 uppercase">
          3. Customize CBSE MCQ Pattern &amp; Difficulty
        </span>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {AI_QUIZ_QUESTION_STYLES.map((style) => {
            const active = questionStyle === style.id;
            return (
              <button
                key={style.id}
                type="button"
                disabled={Boolean(generatingMode)}
                onClick={() => setQuestionStyle(style.id)}
                className={`rounded-xl border p-2.5 text-left transition-all ${
                  active
                    ? 'border-amber-300/55 bg-amber-400/12 text-white'
                    : 'border-white/10 bg-[#060a14] text-slate-300 hover:border-white/25'
                }`}
              >
                <p className="text-xs font-semibold text-white">{style.label}</p>
                <p className="mt-0.5 text-[10px] leading-snug text-slate-400">
                  {style.description}
                </p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">
              Difficulty
            </label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as QuizDifficulty)}
              disabled={Boolean(generatingMode)}
              className="w-full rounded-xl border border-white/12 bg-[#060a14] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
            >
              {QUIZ_DIFFICULTIES.map((diff) => (
                <option key={diff} value={diff}>
                  {diff}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">
              Quiz Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as QuizCategory)}
              disabled={Boolean(generatingMode)}
              className="w-full rounded-xl border border-white/12 bg-[#060a14] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
            >
              {QUIZ_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">
              Number of MCQs
            </label>
            <select
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value) || 5)}
              disabled={Boolean(generatingMode)}
              className="w-full rounded-xl border border-white/12 bg-[#060a14] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
            >
              {QUESTION_COUNT_OPTIONS.map((cnt) => (
                <option key={cnt} value={cnt}>
                  {cnt} MCQs
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">
              Weak Topic Focus (Optional)
            </label>
            <input
              type="text"
              maxLength={120}
              value={customFocus}
              onChange={(e) => setCustomFocus(e.target.value)}
              disabled={Boolean(generatingMode)}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="e.g. ray diagrams, Ohm's law"
              className="conan-dark-input w-full rounded-xl border border-white/12 bg-[#060a14] px-3 py-2 text-xs text-white caret-[#10b981] placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Status messages */}
      {errorMsg && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Action Buttons */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 pt-3.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
          <BookOpen className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
          <span>
            {chapter
              ? `Focused strictly on ${chapter}`
              : `Rationalised NCERT ${classLevel} ${subject} (deleted chapters excluded)`}
          </span>
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={Boolean(generatingMode) || dailyLimitReached}
            onClick={() => void handleGenerate(false)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-100 transition-colors hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {generatingMode === 'library' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {generatingMode === 'library' ? 'Creating MCQs...' : 'Generate & Save to Library'}
            </span>
          </button>

          <button
            type="button"
            disabled={Boolean(generatingMode) || dailyLimitReached}
            onClick={() => void handleGenerate(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-300 px-4 py-2 text-xs font-bold text-[#050811] transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {generatingMode === 'start' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {generatingMode === 'start'
                ? `Crafting Fresh ${classLevel} Quiz...`
                : 'Generate Fresh Quiz & Start'}
            </span>
            {!generatingMode && <Play className="h-3 w-3 fill-current" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </section>
  );
}
