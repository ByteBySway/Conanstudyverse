import { memo, useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  FilePlus2,
  Lock,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { subjectNameToPyqSlug } from '../data/pyqCatalog';
import {
  adminFetchAllSecurityIncidents,
  adminFetchDataRequests,
  adminPublishSecurityIncident,
  deletePyqPaper,
  fetchAllPyqPapersForAdmin,
  savePyqPaper,
  uploadAuthorizedPyqPdf,
} from '../lib/firebase';
import type {
  DataExportRequestRecord,
  DeletionRequestRecord,
  PyqDownloadType,
  PyqExamType,
  PyqMathType,
  PyqPaperRecord,
  PyqSubjectName,
  SecurityIncidentNotice,
} from '../types/studyverse';

interface AdminPyqPageProps {
  isAdmin: boolean;
  isSignedIn: boolean;
  onNavigateHome: () => void;
  onNavigatePyqHub: () => void;
  onOpenAuth: (mode?: 'login' | 'signup') => void;
}

const SUBJECT_NAMES: PyqSubjectName[] = ['Science', 'Mathematics', 'Social Science'];
const EXAM_TYPES: PyqExamType[] = ['Main Board', 'Compartment', 'Sample Paper'];

export const AdminPyqPage = memo(function AdminPyqPage({
  isAdmin,
  isSignedIn,
  onNavigateHome,
  onNavigatePyqHub,
  onOpenAuth,
}: AdminPyqPageProps) {
  const [tab, setTab] = useState<'papers' | 'security' | 'requests'>('papers');
  const [papers, setPapers] = useState<PyqPaperRecord[]>([]);
  const [incidents, setIncidents] = useState<SecurityIncidentNotice[]>([]);
  const [deletions, setDeletions] = useState<DeletionRequestRecord[]>([]);
  const [exportsList, setExportsList] = useState<DataExportRequestRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Add / Edit PYQ form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [paperIdInput, setPaperIdInput] = useState('');
  const [subject, setSubject] = useState<PyqSubjectName>('Science');
  const [year, setYear] = useState<number>(2026);
  const [examinationType, setExaminationType] = useState<PyqExamType>('Main Board');
  const [paperSet, setPaperSet] = useState('Set 1 / Official Portal');
  const [mathematicsType, setMathematicsType] = useState<PyqMathType>('Standard');
  const [downloadType, setDownloadType] = useState<PyqDownloadType>('official_link');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [markingSchemeUrl, setMarkingSchemeUrl] = useState('');
  const [sourceUrl, setSourceUrl] = useState('https://www.cbse.gov.in/cbsenew/question-paper.html');
  const [sourceAttribution, setSourceAttribution] = useState(
    'Central Board of Secondary Education (CBSE) Official Archive',
  );
  const [fileSize, setFileSize] = useState('Official PDF');
  const [storagePath, setStoragePath] = useState('');
  const [isVerified, setIsVerified] = useState(true);
  const [isPublished, setIsPublished] = useState(true);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  // Incident form state
  const [incTitle, setIncTitle] = useState('');
  const [incSeverity, setIncSeverity] = useState<'low' | 'moderate' | 'high'>('low');
  const [incSummary, setIncSummary] = useState('');
  const [incRemediation, setIncRemediation] = useState('');
  const [incCategories, setIncCategories] = useState('account_email, study_progress');
  const [incPublic, setIncPublic] = useState(false);

  const loadAllAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [paperRows, incRows, reqRows] = await Promise.all([
        fetchAllPyqPapersForAdmin(),
        adminFetchAllSecurityIncidents(),
        adminFetchDataRequests(),
      ]);
      setPapers(paperRows);
      setIncidents(incRows);
      setDeletions(reqRows.deletions);
      setExportsList(reqRows.exports);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load admin records.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadAllAdminData();
  }, [loadAllAdminData]);

  const startEdit = (p: PyqPaperRecord) => {
    setEditingId(p.id);
    setPaperIdInput(p.id);
    setSubject(p.subject);
    setYear(p.year);
    setExaminationType(p.examinationType);
    setPaperSet(p.paperSet);
    setMathematicsType(p.mathematicsType);
    setDownloadType(p.downloadType);
    setDownloadUrl(p.downloadUrl);
    setMarkingSchemeUrl(p.markingSchemeUrl || '');
    setSourceUrl(p.sourceUrl);
    setSourceAttribution(p.sourceAttribution);
    setFileSize(p.fileSize);
    setStoragePath(p.storagePath || '');
    setIsVerified(p.isVerified);
    setIsPublished(p.isPublished);
    setStatusMsg(`Editing entry: ${p.id}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => {
    setEditingId(null);
    setPaperIdInput('');
    setSubject('Science');
    setYear(2026);
    setExaminationType('Main Board');
    setPaperSet('Set 1 / Official Portal');
    setMathematicsType('Standard');
    setDownloadType('official_link');
    setDownloadUrl('');
    setMarkingSchemeUrl('');
    setSourceUrl('https://www.cbse.gov.in/cbsenew/question-paper.html');
    setSourceAttribution('Central Board of Secondary Education (CBSE) Official Archive');
    setFileSize('Official PDF');
    setStoragePath('');
    setIsVerified(true);
    setIsPublished(true);
    setUploadPercent(null);
  };

  const handlePdfUpload = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    const subjectSlug = subjectNameToPyqSlug(subject);
    const slugId =
      paperIdInput.trim() ||
      `${subjectSlug}-${year}-${examinationType.toLowerCase().replace(/\s+/g, '-')}`;
    try {
      setUploadPercent(1);
      const res = await uploadAuthorizedPyqPdf(file, subjectSlug, slugId, setUploadPercent);
      setDownloadType('storage_pdf');
      setDownloadUrl(res.downloadUrl);
      setStoragePath(res.storagePath);
      setFileSize(res.fileSize);
      setSourceAttribution('StudyVerse Authorised Educational Archive');
      if (!paperIdInput.trim()) setPaperIdInput(slugId);
      setStatusMsg('Authorised PDF uploaded securely to Firebase Storage.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF upload failed.');
    } finally {
      setUploadPercent(null);
    }
  };

  const handlePaperSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    if (!/^https?:\/\//i.test(downloadUrl.trim())) {
      setErrorMsg('Provide a valid https:// official CBSE link or upload an authorised PDF.');
      return;
    }

    const subjectSlug = subjectNameToPyqSlug(subject);
    const computedId =
      (editingId || paperIdInput.trim() || `${subjectSlug}-${year}-${Date.now()}`)
        .replace(/[^a-zA-Z0-9_-]/g, '-')
        .slice(0, 128);

    setSaving(true);
    try {
      await savePyqPaper({
        id: computedId,
        subject,
        subjectSlug,
        class: 10,
        year,
        examinationType,
        paperSet: paperSet.trim(),
        mathematicsType: subject === 'Mathematics' ? mathematicsType : null,
        downloadType,
        downloadUrl: downloadUrl.trim(),
        markingSchemeUrl: markingSchemeUrl.trim() || undefined,
        sourceUrl: sourceUrl.trim() || downloadUrl.trim(),
        sourceAttribution: sourceAttribution.trim(),
        storagePath: storagePath.trim() || undefined,
        fileSize: fileSize.trim() || 'Official PDF',
        isVerified,
        isPublished,
        createdAt: new Date().toISOString(),
      });
      setStatusMsg(`Saved "${computedId}" to Firestore pyqPapers.`);
      resetForm();
      await loadAllAdminData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save PYQ entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFlags = async (p: PyqPaperRecord, patch: Partial<PyqPaperRecord>) => {
    setErrorMsg(null);
    try {
      await savePyqPaper({ ...p, ...patch });
      await loadAllAdminData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDelete = async (p: PyqPaperRecord) => {
    setErrorMsg(null);
    try {
      await deletePyqPaper(p.id, p.storagePath);
      setStatusMsg(`Removed "${p.id}" from Firestore.`);
      await loadAllAdminData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleIncidentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    if (incTitle.trim().length < 3 || incSummary.trim().length < 10) {
      setErrorMsg('Enter an incident title and detailed factual summary (min 10 chars).');
      return;
    }
    try {
      await adminPublishSecurityIncident({
        title: incTitle.trim(),
        severity: incSeverity,
        summary: incSummary.trim(),
        affectedDataCategories: incCategories
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        remediationSteps: incRemediation.trim() || 'Session revocation and audit verification completed.',
        isPublicNotice: incPublic,
      });
      setStatusMsg('Security incident notice recorded.');
      setIncTitle('');
      setIncSummary('');
      setIncRemediation('');
      await loadAllAdminData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save security incident notice.');
    }
  };

  if (!isSignedIn || !isAdmin) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-20 text-center">
        <div className="rounded-3xl border border-white/10 bg-[#080b13] p-8">
          <Lock className="mx-auto h-10 w-10 text-[#e5c158]" aria-hidden="true" />
          <h1 className="font-display mt-4 text-3xl font-semibold text-[#f4f1ea]">
            Authorised Admin Access Only
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-400 sm:text-sm">
            Managing the 10 Years PYQ Bank, authorised PDF uploads, and DPDP security notices is
            restricted to verified StudyVerse administrators and enforced server-side in Firestore
            and Storage security rules.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {!isSignedIn && (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="min-h-[44px] rounded-xl bg-[#e5c158] px-5 py-2 text-xs font-semibold text-[#05070d]"
              >
                Admin Log In
              </button>
            )}
            <button
              type="button"
              onClick={onNavigatePyqHub}
              className="min-h-[44px] rounded-xl border border-white/15 bg-[#05070d] px-5 py-2 text-xs font-medium text-slate-200 hover:border-[#e5c158]/50"
            >
              Back to PYQ Bank
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-[#e5c158]">
            ADMIN CONSOLE · NOINDEX PRIVATE VIEW
          </p>
          <h1 className="font-display mt-1 text-3xl font-semibold text-[#f4f1ea] sm:text-4xl">
            PYQ Bank &amp; DPDP Security Management
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onNavigatePyqHub}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#0a0d16] px-4 py-2 text-xs font-medium text-slate-200 hover:border-[#e5c158]/50"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>View Public PYQ Bank</span>
          </button>
          <button
            type="button"
            onClick={onNavigateHome}
            className="min-h-[42px] rounded-xl border border-white/15 bg-[#0a0d16] px-4 py-2 text-xs font-medium text-slate-300"
          >
            Home
          </button>
        </div>
      </div>

      {/* Console Sub-Tabs */}
      <div className="mt-5 flex flex-wrap gap-2">
        {[
          { key: 'papers' as const, label: `PYQ Papers (${papers.length})` },
          { key: 'security' as const, label: `Breach Preparedness (${incidents.length})` },
          {
            key: 'requests' as const,
            label: `Data Rights Logs (${deletions.length + exportsList.length})`,
          },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`min-h-[42px] rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
              tab === item.key
                ? 'border-[#e5c158] bg-[#e5c158] text-[#05070d]'
                : 'border-white/15 bg-[#080b13] text-slate-300 hover:border-[#e5c158]/50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {tab === 'papers' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Add / Edit Paper Form */}
          <form
            onSubmit={(e) => void handlePaperSubmit(e)}
            className="space-y-4 rounded-2xl border border-white/10 bg-[#080b13] p-5 lg:col-span-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#f4f1ea]">
                <FilePlus2 className="h-4 w-4 text-[#e5c158]" aria-hidden="true" />
                <span>{editingId ? `Edit ${editingId}` : 'Add Verified PYQ Entry'}</span>
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-[#e5c158] hover:underline"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400">Subject</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value as PyqSubjectName)}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-xs text-[#f4f1ea]"
                >
                  {SUBJECT_NAMES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400">Exam Year</label>
                <input
                  type="number"
                  min={2010}
                  max={2035}
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-xs text-[#f4f1ea]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400">Examination Type</label>
                <select
                  value={examinationType}
                  onChange={(e) => setExaminationType(e.target.value as PyqExamType)}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-xs text-[#f4f1ea]"
                >
                  {EXAM_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              {subject === 'Mathematics' ? (
                <div>
                  <label className="block text-[11px] text-slate-400">Maths Stream</label>
                  <select
                    value={mathematicsType || 'Standard'}
                    onChange={(e) =>
                      setMathematicsType(
                        e.target.value === 'null' ? null : (e.target.value as 'Standard' | 'Basic'),
                      )
                    }
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-xs text-[#f4f1ea]"
                  >
                    <option value="Standard">Standard (041)</option>
                    <option value="Basic">Basic (241)</option>
                    <option value="null">Unified / Both</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] text-slate-400">Document ID</label>
                  <input
                    type="text"
                    value={paperIdInput}
                    disabled={Boolean(editingId)}
                    onChange={(e) => setPaperIdInput(e.target.value)}
                    placeholder="auto-generated if blank"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-xs text-[#f4f1ea]"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-[11px] text-slate-400">Paper Set Label</label>
              <input
                type="text"
                required
                value={paperSet}
                onChange={(e) => setPaperSet(e.target.value)}
                placeholder="e.g. Set 1 / Official All-India Bundle"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-xs text-[#f4f1ea]"
              />
            </div>

            {/* Authorised PDF Upload OR Official URL */}
            <div className="rounded-xl border border-white/10 bg-[#05070d] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#e5c158]">
                  Authorised PDF Upload (Firebase Storage)
                </span>
                {uploadPercent !== null && (
                  <span className="font-mono-tabular text-[11px] text-emerald-300">
                    {uploadPercent}%
                  </span>
                )}
              </div>
              <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 px-3 py-2.5 text-xs text-slate-300 hover:border-[#e5c158]">
                <Upload className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span>Select Authorised PDF (max 25 MB)</span>
                <input
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={(e) => void handlePdfUpload(e.target.files?.[0])}
                />
              </label>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400">
                Download / Official CBSE Link URL
              </label>
              <input
                type="url"
                required
                value={downloadUrl}
                onChange={(e) => setDownloadUrl(e.target.value)}
                placeholder="https://www.cbse.gov.in/... or Firebase Storage URL"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-xs text-[#f4f1ea]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400">File Size Label</label>
                <input
                  type="text"
                  value={fileSize}
                  onChange={(e) => setFileSize(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-xs text-[#f4f1ea]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400">Marking Scheme URL (Opt.)</label>
                <input
                  type="url"
                  value={markingSchemeUrl}
                  onChange={(e) => setMarkingSchemeUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-xs text-[#f4f1ea]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400">Source Attribution</label>
              <input
                type="text"
                required
                value={sourceAttribution}
                onChange={(e) => setSourceAttribution(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-xs text-[#f4f1ea]"
              />
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-slate-300">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isVerified}
                  onChange={(e) => setIsVerified(e.target.checked)}
                />
                <span>Verified Permission / Official Link</span>
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                />
                <span>Published Live</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] w-full rounded-xl bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078] disabled:opacity-60"
            >
              {saving ? 'Saving to Firestore...' : editingId ? 'Update PYQ Entry' : 'Publish PYQ Entry'}
            </button>
          </form>

          {/* Existing Entries Table */}
          <div className="rounded-2xl border border-white/10 bg-[#080b13] p-5 lg:col-span-7">
            <h2 className="text-sm font-semibold text-[#f4f1ea]">
              Catalog &amp; Firestore PYQ Entries ({loading ? '...' : papers.length})
            </h2>
            <div className="mt-4 max-h-[640px] space-y-2.5 overflow-y-auto pr-1">
              {papers.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#05070d] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#f4f1ea]">
                      {p.year} · {p.subject}{' '}
                      {p.mathematicsType ? `(${p.mathematicsType})` : ''} · {p.examinationType}
                    </p>
                    <p className="truncate text-[11px] text-slate-400">
                      {p.paperSet} · {p.fileSize} · {p.id}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleFlags(p, { isPublished: !p.isPublished })}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                        p.isPublished
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                          : 'border-white/15 text-slate-400'
                      }`}
                    >
                      {p.isPublished ? 'Published' : 'Hidden'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(p)}
                      aria-label={`Edit ${p.id}`}
                      className="rounded-lg border border-white/15 p-1.5 text-slate-300 hover:border-[#e5c158]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(p)}
                      aria-label={`Delete ${p.id}`}
                      className="rounded-lg border border-rose-500/30 p-1.5 text-rose-300 hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={(e) => void handleIncidentSubmit(e)}
            className="space-y-4 rounded-2xl border border-white/10 bg-[#080b13] p-5 lg:col-span-5"
          >
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#f4f1ea]">
              <ShieldAlert className="h-4 w-4 text-[#e5c158]" aria-hidden="true" />
              <span>Publish DPDP Security Incident / Breach Notice</span>
            </h2>
            <p className="text-xs leading-relaxed text-slate-400">
              Maintains India DPDP Act Sec 8(6) &amp; DPDP Rules Rule 7 readiness for timely
              intimation to Data Principals and CERT-In / Data Protection Board when required.
            </p>
            <div>
              <label className="block text-[11px] text-slate-400">Incident Title</label>
              <input
                type="text"
                required
                value={incTitle}
                onChange={(e) => setIncTitle(e.target.value)}
                placeholder="e.g. Scheduled Key Rotation & Session Reset"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-xs text-[#f4f1ea]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400">Severity</label>
              <select
                value={incSeverity}
                onChange={(e) => setIncSeverity(e.target.value as 'low' | 'moderate' | 'high')}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-xs text-[#f4f1ea]"
              >
                <option value="low">Low</option>
                <option value="moderate">Moderate</option>
                <option value="high">High</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400">Summary of Facts</label>
              <textarea
                rows={3}
                required
                value={incSummary}
                onChange={(e) => setIncSummary(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#05070d] p-3 text-xs text-[#f4f1ea]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400">
                Affected Data Categories (comma-separated)
              </label>
              <input
                type="text"
                value={incCategories}
                onChange={(e) => setIncCategories(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#05070d] px-3 text-xs text-[#f4f1ea]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400">Remediation Steps Taken</label>
              <textarea
                rows={2}
                value={incRemediation}
                onChange={(e) => setIncRemediation(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#05070d] p-3 text-xs text-[#f4f1ea]"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={incPublic}
                onChange={(e) => setIncPublic(e.target.checked)}
              />
              <span>Display as Public User Breach Notice</span>
            </label>
            <button
              type="submit"
              className="min-h-[44px] w-full rounded-xl bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d]"
            >
              Record Security Incident
            </button>
          </form>

          <div className="rounded-2xl border border-white/10 bg-[#080b13] p-5 lg:col-span-7">
            <h2 className="text-sm font-semibold text-[#f4f1ea]">
              Incident Log &amp; Internal Containment Protocol
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Runbook: (1) Revoke compromised credentials / Firebase tokens, (2) Harden affected
              Firestore/Storage rules, (3) Notify affected Data Principals &amp; regulatory board
              promptly with clear mitigation actions.
            </p>
            <div className="mt-4 space-y-3">
              {incidents.length === 0 ? (
                <p className="rounded-xl border border-white/10 bg-[#05070d] p-4 text-xs text-slate-400">
                  No security incidents recorded.
                </p>
              ) : (
                incidents.map((inc) => (
                  <div
                    key={inc.incidentId}
                    className="rounded-xl border border-white/10 bg-[#05070d] p-4"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#f4f1ea]">{inc.title}</span>
                      <span className="font-mono-tabular text-[11px] text-[#e5c158]">
                        {inc.severity.toUpperCase()} · {inc.isPublicNotice ? 'PUBLIC NOTICE' : 'INTERNAL'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">{inc.summary}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Mitigation: {inc.remediationSteps}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'requests' && (
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-[#080b13] p-5">
            <h2 className="text-sm font-semibold text-[#f4f1ea]">
              DPDP Account Deletion Requests ({deletions.length})
            </h2>
            <div className="mt-4 space-y-2.5">
              {deletions.map((d) => (
                <div
                  key={d.requestId}
                  className="rounded-xl border border-white/10 bg-[#05070d] p-3 text-xs"
                >
                  <p className="font-semibold text-[#f4f1ea]">
                    {d.email} · <span className="text-[#e5c158]">{d.status}</span>
                  </p>
                  <p className="mt-0.5 text-slate-400">
                    {d.reason} · {d.createdAtIso}
                  </p>
                </div>
              ))}
              {deletions.length === 0 && (
                <p className="text-xs text-slate-500">No deletion requests logged yet.</p>
              )}
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#080b13] p-5">
            <h2 className="text-sm font-semibold text-[#f4f1ea]">
              DPDP Data Access Exports ({exportsList.length})
            </h2>
            <div className="mt-4 space-y-2.5">
              {exportsList.map((eItem) => (
                <div
                  key={eItem.requestId}
                  className="rounded-xl border border-white/10 bg-[#05070d] p-3 text-xs"
                >
                  <p className="font-mono-tabular font-semibold text-[#f4f1ea]">
                    UID: {eItem.userId} · {eItem.status}
                  </p>
                  <p className="mt-0.5 text-slate-400">{eItem.exportedAtIso}</p>
                </div>
              ))}
              {exportsList.length === 0 && (
                <p className="text-xs text-slate-500">No data exports logged yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
});
