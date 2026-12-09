import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  deleteAdminQuiz,
  generateAdminDraftQuizWithAi,
  saveAdminQuiz,
  seedVerifiedCatalogToFirestore,
  toggleAdminQuizStatus,
  type AdminQuizFormInput,
} from '../../lib/quizClient';
import {
  QUIZ_CATEGORIES,
  QUIZ_CLASS_LEVELS,
  QUIZ_DIFFICULTIES,
  SUBJECTS_BY_CLASS,
  type QuizAdminQuestion,
  type QuizCategory,
  type QuizClassLevel,
  type QuizDefinition,
  type QuizDifficulty,
  type QuizStatus,
} from '../../types/quiz';

interface QuizAdminPanelProps {
  user: User;
  quizzes: QuizDefinition[];
  onRefreshCatalog: () => Promise<void>;
}

function createEmptyQuestion(index: number): QuizAdminQuestion {
  return {
    id: `q${index + 1}`,
    prompt: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    explanation: '',
  };
}

function buildBlankForm(defaultClass: QuizClassLevel = 'Class 10'): AdminQuizFormInput {
  return {
    title: '',
    description: '',
    classLevel: defaultClass,
    subject: SUBJECTS_BY_CLASS[defaultClass][0] || 'Maths',
    chapter: '',
    topic: '',
    difficulty: 'Medium',
    category: 'Chapter-wise Quiz',
    isFreeStarter: false,
    starterOrder: null,
    timeLimitSec: null,
    maxAttempts: 3,
    status: 'published',
    questions: [createEmptyQuestion(0), createEmptyQuestion(1), createEmptyQuestion(2)],
  };
}

export function QuizAdminPanel({
  user,
  quizzes,
  onRefreshCatalog,
}: QuizAdminPanelProps) {
  const [filterClass, setFilterClass] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [editingQuiz, setEditingQuiz] = useState<QuizDefinition | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [form, setForm] = useState<AdminQuizFormInput>(() => buildBlankForm());
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const filteredQuizzes = useMemo(() => {
    return quizzes.filter((q) => {
      if (q.source === 'ai') return false;
      if (filterClass !== 'ALL' && q.classLevel !== filterClass) return false;
      if (filterStatus !== 'ALL' && q.status !== filterStatus) return false;
      return true;
    });
  }, [filterClass, filterStatus, quizzes]);

  const openCreateForm = () => {
    setEditingQuiz(null);
    setForm(buildBlankForm(filterClass !== 'ALL' ? (filterClass as QuizClassLevel) : 'Class 10'));
    setErrorMsg('');
    setSuccessMsg('');
    setShowEditor(true);
  };

  const openEditForm = (quiz: QuizDefinition) => {
    setEditingQuiz(quiz);
    setForm({
      id: quiz.id,
      title: quiz.title,
      description: quiz.description,
      classLevel: quiz.classLevel,
      subject: quiz.subject,
      chapter: quiz.chapter,
      topic: quiz.topic,
      difficulty: quiz.difficulty,
      category: quiz.category,
      isFreeStarter: quiz.isFreeStarter,
      starterOrder: quiz.starterOrder,
      timeLimitSec: quiz.timeLimitSec,
      maxAttempts: quiz.maxAttempts || 3,
      status: quiz.status,
      createdAtIso: quiz.createdAtIso,
      questions: (quiz.questions || []).map((q, idx) => ({
        id: q.id || `q${idx + 1}`,
        prompt: q.prompt,
        options: [...q.options] as [string, string, string, string],
        correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
        explanation: q.explanation || '',
      })),
    });
    setErrorMsg('');
    setSuccessMsg('');
    setShowEditor(true);
  };

  const updateQuestionField = (
    qIdx: number,
    patch: Partial<QuizAdminQuestion>,
  ) => {
    setForm((prev) => ({
      ...prev,
      questions: prev.questions.map((q, idx) => (idx === qIdx ? { ...q, ...patch } : q)),
    }));
  };

  const updateQuestionOption = (qIdx: number, optIdx: number, value: string) => {
    setForm((prev) => ({
      ...prev,
      questions: prev.questions.map((q, idx) => {
        if (idx !== qIdx) return q;
        const nextOpts = [...q.options] as [string, string, string, string];
        nextOpts[optIdx] = value;
        return { ...q, options: nextOpts };
      }),
    }));
  };

  const handleSaveQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('save');
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const saved = await saveAdminQuiz(user, form, Boolean(editingQuiz));
      await onRefreshCatalog();
      setShowEditor(false);
      setEditingQuiz(null);
      setSuccessMsg(`Quiz "${saved.title}" saved and signed (${saved.status}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save quiz.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleStatus = async (quiz: QuizDefinition) => {
    const nextStatus: QuizStatus = quiz.status === 'published' ? 'unpublished' : 'published';
    setBusyAction(`status-${quiz.id}`);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await toggleAdminQuizStatus(user, quiz, nextStatus);
      await onRefreshCatalog();
      setSuccessMsg(`"${quiz.title}" is now ${nextStatus}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update quiz status.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteQuiz = async (quiz: QuizDefinition) => {
    if (quiz.source !== 'firestore') {
      setErrorMsg(
        'Built-in NCERT starter quizzes can be unpublished or overridden by editing them. Only Firestore-stored quizzes can be permanently deleted.',
      );
      return;
    }
    setBusyAction(`delete-${quiz.id}`);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await deleteAdminQuiz(quiz.id);
      await onRefreshCatalog();
      setSuccessMsg(`Deleted Firestore quiz "${quiz.title}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete quiz.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSeedLibrary = async () => {
    setBusyAction('seed');
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const count = await seedVerifiedCatalogToFirestore(user);
      await onRefreshCatalog();
      setSuccessMsg(
        `Synced ${count} verified NCERT quizzes (Classes 6–12) into Firestore conan_quizzes.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not sync verified library.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAiAutoDraft = async () => {
    setBusyAction('ai-draft');
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await generateAdminDraftQuizWithAi(user, {
        classLevel: form.classLevel,
        subject: form.subject,
        chapter: form.chapter.trim() || undefined,
        difficulty: form.difficulty,
        category: form.category,
        questionCount: Math.max(5, Math.min(10, form.questions.length || 5)),
        customFocus: form.topic.trim() || undefined,
        avoidTitles: quizzes
          .filter((q) => q.classLevel === form.classLevel)
          .map((q) => q.title)
          .slice(0, 10),
      });
      const draft = res.quiz;
      setForm((prev) => ({
        ...prev,
        title: draft.title,
        description: draft.description,
        chapter: draft.chapter,
        topic: draft.topic,
        timeLimitSec: draft.timeLimitSec,
        questions: draft.questions.map((q, idx) => ({
          id: q.id || `q${idx + 1}`,
          prompt: q.prompt,
          options: [...q.options] as [string, string, string, string],
          correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
          explanation: q.explanation || '',
        })),
      }));
      setSuccessMsg(
        `AI drafted "${draft.title}" (${draft.questions.length} NCERT New Syllabus questions). Review every answer below, then click "Validate & Save Quiz" to publish globally.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to auto-draft NCERT quiz with AI right now.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Admin Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/25 bg-[#0c1121] p-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-amber-300 uppercase">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Verified Admin Quiz CMS
          </span>
          <h3 className="mt-1 font-display text-base font-semibold text-white">
            Manage NCERT Class-Wise Quizzes Without Code Changes
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Add, edit, publish, unpublish, or delete quizzes. Every quiz is server-validated &amp; signed before saving to Firestore.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => void handleSeedLibrary()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/25 disabled:opacity-50"
          >
            {busyAction === 'seed' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Sync NCERT Library to Firestore</span>
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={openCreateForm}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-300 px-4 py-2 text-xs font-bold text-[#050811] hover:opacity-95 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add New Quiz</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Editor Form */}
      {showEditor && (
        <form
          onSubmit={(e) => void handleSaveQuiz(e)}
          className="space-y-4 rounded-2xl border border-emerald-400/30 bg-[#0b101e] p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <h4 className="font-display text-sm font-semibold text-white">
              {editingQuiz ? `Edit Quiz: ${editingQuiz.title}` : 'Create Verified NCERT Quiz'}
            </h4>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => void handleAiAutoDraft()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/35 bg-cyan-500/15 px-3 py-1.5 text-[11px] font-semibold text-cyan-100 hover:bg-cyan-500/25 disabled:opacity-50"
              >
                {busyAction === 'ai-draft' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {busyAction === 'ai-draft' ? 'Drafting with AI...' : 'Auto-Draft NCERT with AI'}
                </span>
                {busyAction !== 'ai-draft' && <Sparkles className="h-3 w-3" aria-hidden="true" />}
              </button>
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-medium text-slate-300">Quiz Title</label>
              <input
                type="text"
                required
                minLength={4}
                maxLength={120}
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Quadratic Equations Board Practice"
                className="w-full rounded-xl border border-white/12 bg-[#060913] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as QuizStatus }))}
                className="w-full rounded-xl border border-white/12 bg-[#060913] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="unpublished">Unpublished</option>
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 block text-[11px] font-medium text-slate-300">Description</label>
              <input
                type="text"
                required
                minLength={10}
                maxLength={320}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Concise NCERT-aligned overview of what students will master"
                className="w-full rounded-xl border border-white/12 bg-[#060913] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">Class</label>
              <select
                value={form.classLevel}
                onChange={(e) => {
                  const nextClass = e.target.value as QuizClassLevel;
                  setForm((p) => ({
                    ...p,
                    classLevel: nextClass,
                    subject: SUBJECTS_BY_CLASS[nextClass][0] || p.subject,
                  }));
                }}
                className="w-full rounded-xl border border-white/12 bg-[#060913] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              >
                {QUIZ_CLASS_LEVELS.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">Subject</label>
              <input
                type="text"
                required
                list="admin-subject-options"
                value={form.subject}
                onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
                className="w-full rounded-xl border border-white/12 bg-[#060913] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              />
              <datalist id="admin-subject-options">
                {SUBJECTS_BY_CLASS[form.classLevel].map((subj) => (
                  <option key={subj} value={subj} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value as QuizCategory }))}
                className="w-full rounded-xl border border-white/12 bg-[#060913] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              >
                {QUIZ_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">Chapter</label>
              <input
                type="text"
                required
                value={form.chapter}
                onChange={(e) => setForm((p) => ({ ...p, chapter: e.target.value }))}
                placeholder="e.g. Ch 4: Quadratic Equations"
                className="w-full rounded-xl border border-white/12 bg-[#060913] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">Topic</label>
              <input
                type="text"
                required
                value={form.topic}
                onChange={(e) => setForm((p) => ({ ...p, topic: e.target.value }))}
                placeholder="e.g. Discriminant & Nature of Roots"
                className="w-full rounded-xl border border-white/12 bg-[#060913] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">Difficulty</label>
              <select
                value={form.difficulty}
                onChange={(e) =>
                  setForm((p) => ({ ...p, difficulty: e.target.value as QuizDifficulty }))
                }
                className="w-full rounded-xl border border-white/12 bg-[#060913] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              >
                {QUIZ_DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                Max Attempts (1–3)
              </label>
              <input
                type="number"
                min={1}
                max={3}
                value={form.maxAttempts}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    maxAttempts: Math.max(1, Math.min(3, Number(e.target.value) || 3)),
                  }))
                }
                className="w-full rounded-xl border border-white/12 bg-[#060913] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                Optional Timer (seconds)
              </label>
              <input
                type="number"
                min={30}
                max={3600}
                placeholder="Blank = untimed"
                value={form.timeLimitSec ?? ''}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    timeLimitSec: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                className="w-full rounded-xl border border-white/12 bg-[#060913] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div className="flex items-end gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/12 bg-[#060913] px-3 py-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={form.isFreeStarter}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      isFreeStarter: e.target.checked,
                      starterOrder: e.target.checked ? p.starterOrder ?? 1 : null,
                    }))
                  }
                  className="accent-emerald-400"
                />
                <span>Free Starter Quiz</span>
              </label>
              {form.isFreeStarter && (
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={form.starterOrder ?? 1}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      starterOrder: Math.max(1, Math.min(5, Number(e.target.value) || 1)),
                    }))
                  }
                  aria-label="Starter order 1 to 5"
                  className="w-16 rounded-xl border border-white/12 bg-[#060913] px-2.5 py-2 text-xs text-white"
                />
              )}
            </div>
          </div>

          {/* Questions Builder */}
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div className="flex items-center justify-between">
              <h5 className="text-xs font-semibold text-white">
                Questions ({form.questions.length}) — 4 Options + NCERT Explanation Required
              </h5>
              <button
                type="button"
                disabled={form.questions.length >= 25}
                onClick={() =>
                  setForm((p) => ({
                    ...p,
                    questions: [...p.questions, createEmptyQuestion(p.questions.length)],
                  }))
                }
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-500/25 disabled:opacity-40"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>Add Question</span>
              </button>
            </div>

            {form.questions.map((q, qIdx) => (
              <div
                key={`edit-q-${qIdx}`}
                className="space-y-2.5 rounded-xl border border-white/10 bg-[#070b15] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-xs font-semibold text-amber-300">
                    Question {qIdx + 1}
                  </span>
                  {form.questions.length > 3 && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          questions: p.questions.filter((_, idx) => idx !== qIdx),
                        }))
                      }
                      className="text-[11px] text-rose-300 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  required
                  value={q.prompt}
                  onChange={(e) => updateQuestionField(qIdx, { prompt: e.target.value })}
                  placeholder="Enter verified NCERT question statement"
                  className="w-full rounded-lg border border-white/12 bg-[#0c1121] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
                />

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {q.options.map((opt, optIdx) => (
                    <div key={`opt-${qIdx}-${optIdx}`} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`correct-q-${qIdx}`}
                        checked={q.correctIndex === optIdx}
                        onChange={() => updateQuestionField(qIdx, { correctIndex: optIdx })}
                        aria-label={`Mark option ${optIdx + 1} as correct`}
                        className="accent-emerald-400"
                      />
                      <input
                        type="text"
                        required
                        value={opt}
                        onChange={(e) => updateQuestionOption(qIdx, optIdx, e.target.value)}
                        placeholder={`Option ${optIdx + 1}`}
                        className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0c1121] px-2.5 py-1.5 text-xs text-white focus:border-emerald-400 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>

                <input
                  type="text"
                  required
                  value={q.explanation}
                  onChange={(e) => updateQuestionField(qIdx, { explanation: e.target.value })}
                  placeholder="Clear NCERT-aligned explanation for the correct answer"
                  className="w-full rounded-lg border border-white/10 bg-[#0c1121] px-3 py-1.5 text-xs text-slate-200 focus:border-amber-300 focus:outline-none"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={() => setShowEditor(false)}
              className="rounded-xl border border-white/15 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyAction === 'save'}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-5 py-2 text-xs font-bold text-[#050811] hover:bg-emerald-100 disabled:opacity-50"
            >
              {busyAction === 'save' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Validate &amp; Save Quiz</span>
            </button>
          </div>
        </form>
      )}

      {/* Admin Quiz List Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={filterClass}
          onChange={(e) => setFilterClass(e.target.value)}
          aria-label="Filter quizzes by class"
          className="rounded-xl border border-white/12 bg-[#0b101e] px-3 py-2 text-xs text-white"
        >
          <option value="ALL">All Classes (6–12)</option>
          {QUIZ_CLASS_LEVELS.map((cls) => (
            <option key={cls} value={cls}>
              {cls}
            </option>
          ))}
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          aria-label="Filter quizzes by status"
          className="rounded-xl border border-white/12 bg-[#0b101e] px-3 py-2 text-xs text-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="unpublished">Unpublished</option>
        </select>

        <span className="ml-auto font-mono-tabular text-xs text-slate-400">
          {filteredQuizzes.length} quizzes
        </span>
      </div>

      {/* Quiz Management Table */}
      <div className="space-y-2">
        {filteredQuizzes.map((quiz) => (
          <div
            key={quiz.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/8 bg-[#0b101e] px-3.5 py-3"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-slate-200">
                  {quiz.classLevel}
                </span>
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-200">
                  {quiz.subject}
                </span>
                <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-amber-200">
                  {quiz.category}
                </span>
                {quiz.isFreeStarter && (
                  <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-indigo-200">
                    Free Starter #{quiz.starterOrder ?? 1}
                  </span>
                )}
                <span
                  className={`rounded px-1.5 py-0.5 uppercase ${
                    quiz.status === 'published'
                      ? 'bg-emerald-500/20 text-emerald-200'
                      : quiz.status === 'draft'
                        ? 'bg-amber-500/20 text-amber-200'
                        : 'bg-rose-500/20 text-rose-200'
                  }`}
                >
                  {quiz.status}
                </span>
                <span className="text-slate-500">({quiz.source})</span>
              </div>
              <p className="mt-1 truncate text-xs font-semibold text-white">{quiz.title}</p>
              <p className="truncate text-[11px] text-slate-400">
                {quiz.chapter} · {quiz.questionCount} Qs · Max {quiz.maxAttempts} attempts
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => openEditForm(quiz)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/[0.1]"
              >
                <Edit3 className="h-3 w-3" aria-hidden="true" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                disabled={busyAction === `status-${quiz.id}`}
                onClick={() => void handleToggleStatus(quiz)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300/30 bg-amber-400/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-100 hover:bg-amber-400/20"
              >
                {quiz.status === 'published' ? (
                  <>
                    <EyeOff className="h-3 w-3" aria-hidden="true" />
                    <span>Unpublish</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    <span>Publish</span>
                  </>
                )}
              </button>
              {quiz.source === 'firestore' && (
                <button
                  type="button"
                  disabled={busyAction === `delete-${quiz.id}`}
                  onClick={() => void handleDeleteQuiz(quiz)}
                  aria-label={`Delete ${quiz.title}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-medium text-rose-200 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
