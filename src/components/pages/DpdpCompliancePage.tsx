import { useState, type FormEvent } from 'react';
import { Check, Copy, Mail } from 'lucide-react';
import type { PublicPageView } from '../../lib/seo';
import { SITE_LEGAL_CONFIG } from '../../lib/siteConfig';
import { LegalPageLayout } from '../LegalPageLayout';

interface PageCommonProps {
  isSignedIn: boolean;
  onNavigatePage: (view: PublicPageView) => void;
  onNavigateHomeSection: (sectionId: string) => void;
  onOpenWorkspace: () => void;
}

const TOC = [
  { id: 'overview', label: 'DPDP Act Framework' },
  { id: 'section-9', label: 'Children’s Safeguards (Sec. 9)' },
  { id: 'rights-matrix', label: 'Data Principal Rights' },
  { id: 'request-form', label: 'Submit a Data Request' },
  { id: 'escalation', label: 'Grievance & Board Escalation' },
];

const DPDP_REQUEST_TYPES = [
  'Right to Access Personal Data (Section 11)',
  'Right to Correction / Update of Data (Section 12)',
  'Right to Permanent Erasure / Account Deletion (Section 12)',
  'Withdrawal of Consent (Section 6)',
  'Parental / Guardian Verification or Child Account Deletion (Section 9)',
  'Nomination of Authorised Representative (Section 14)',
  'Formal Privacy Grievance (Section 13)',
];

export function DpdpCompliancePage(props: PageCommonProps) {
  const [fullName, setFullName] = useState('');
  const [accountEmail, setAccountEmail] = useState('');
  const [requesterRole, setRequesterRole] = useState<'student' | 'parent' | 'nominee'>('student');
  const [requestType, setRequestType] = useState(DPDP_REQUEST_TYPES[0]);
  const [details, setDetails] = useState('');
  const [formError, setFormError] = useState('');
  const [preparedRequest, setPreparedRequest] = useState<{
    referenceId: string;
    mailtoHref: string;
    formattedBody: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const handlePrepareRequest = (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = fullName.trim();
    const cleanEmail = accountEmail.trim();
    const cleanDetails = details.trim();

    if (cleanName.length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Please enter a valid email address associated with the account.');
      return;
    }
    if (cleanDetails.length < 10) {
      setFormError('Please provide a brief description of your request (at least 10 characters).');
      return;
    }

    const referenceId = `DPDP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;

    const roleLabel =
      requesterRole === 'parent'
        ? 'Parent / Lawful Guardian (Under-18 Data Principal)'
        : requesterRole === 'nominee'
          ? 'Authorised Nominee (Section 14)'
          : 'Data Principal (Account Holder)';

    const subject = `[${referenceId}] ${requestType} — CONAN AI`;
    const formattedBody = [
      `DPDP Act, 2023 Formal Request — ${SITE_LEGAL_CONFIG.legalEntityName}`,
      `Reference ID: ${referenceId}`,
      `Date: ${new Date().toISOString()}`,
      `Request Category: ${requestType}`,
      `Requester Role: ${roleLabel}`,
      `Full Name: ${cleanName}`,
      `Registered Account Email: ${cleanEmail}`,
      '',
      'Request Details:',
      cleanDetails,
    ].join('\n');

    const mailtoHref = `mailto:${SITE_LEGAL_CONFIG.grievanceEmail}?subject=${encodeURIComponent(
      subject,
    )}&body=${encodeURIComponent(formattedBody)}`;

    setPreparedRequest({ referenceId, mailtoHref, formattedBody });
  };

  const handleCopyBody = async () => {
    if (!preparedRequest) return;
    try {
      await navigator.clipboard.writeText(preparedRequest.formattedBody);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <LegalPageLayout
      currentView="dpdp-compliance"
      title="India DPDP Act, 2023 Compliance"
      subtitle="Transparent safeguards, child-protection controls, and direct Data Principal rights for learners and parents across India under the Digital Personal Data Protection Act, 2023."
      metaItems={[
        'Digital Personal Data Protection Act, 2023 (India)',
        `Updated: ${SITE_LEGAL_CONFIG.lastUpdated}`,
        'Child-Safe EdTech Posture',
      ]}
      toc={TOC}
      {...props}
    >
      <section id="overview" className="scroll-mt-24 space-y-4">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Our DPDP Act, 2023 Framework
        </h2>
        <p>
          As an educational technology platform serving Indian students,{' '}
          <strong className="text-white">{SITE_LEGAL_CONFIG.legalEntityName}</strong> structures its
          engineering and privacy practices around the statutory duties of a Data Fiduciary under
          the Digital Personal Data Protection Act, 2023:
        </p>
        <ul className="list-disc space-y-2.5 pl-5">
          <li>
            <strong className="text-white">Itemised Notice (Section 5):</strong> Clear, plain-English
            disclosure of every category of personal data collected, why it is needed, and how to
            exercise your rights—never buried in dense legal jargon.
          </li>
          <li>
            <strong className="text-white">Free &amp; Specific Consent (Section 6):</strong> Account
            creation and optional plan upgrades require explicit user action, with zero hidden
            auto-debit mandates and effortless consent withdrawal.
          </li>
          <li>
            <strong className="text-white">Reasonable Security Safeguards (Section 8):</strong>{' '}
            HTTPS encryption, server-side secret isolation, cryptographic Firebase ID token
            verification, and private owner-only Firestore rules to prevent unauthorised access or
            personal data breaches.
          </li>
          <li>
            <strong className="text-white">Storage Limitation:</strong> Student chats can be deleted
            instantly from Account Settings, and erased records are removed from active student
            storage.
          </li>
        </ul>
      </section>

      <section id="section-9" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Special Protections for School Students Under 18 (Section 9)
        </h2>
        <p>
          Section 9 of the DPDP Act imposes strict duties when processing personal data of children
          (under 18 years of age). CONAN AI enforces the following commitments across{' '}
          {SITE_LEGAL_CONFIG.domain}:
        </p>
        <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-[#070b18] p-4">
            <h3 className="font-display text-base font-semibold text-white">
              Zero Behavioral Tracking
            </h3>
            <p className="mt-1.5 text-sm leading-6 text-slate-400">
              We do not build cross-site behavioral profiles of minors or deploy invasive tracking
              pixels inside the student study workspace.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#070b18] p-4">
            <h3 className="font-display text-base font-semibold text-white">
              Non-Personalized Child-Safe Ads
            </h3>
            <p className="mt-1.5 text-sm leading-6 text-slate-400">
              Advertising placements follow Google AdSense child-safe, non-personalized serving
              standards rather than targeted behavioral advertising.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#070b18] p-4">
            <h3 className="font-display text-base font-semibold text-white">
              Parental / Guardian Controls
            </h3>
            <p className="mt-1.5 text-sm leading-6 text-slate-400">
              Parents and lawful guardians may request access to, correction of, or full erasure of
              their minor child’s account at any time via the request desk below.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#070b18] p-4">
            <h3 className="font-display text-base font-semibold text-white">
              Zero Third-Party Data Sale
            </h3>
            <p className="mt-1.5 text-sm leading-6 text-slate-400">
              Student questions, class levels, and contact emails are never sold or shared with
              coaching agencies, telemarketers, or lead brokers.
            </p>
          </div>
        </div>
      </section>

      <section id="rights-matrix" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Summary of Your Statutory Rights
        </h2>
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-white/10 bg-white/[0.03] text-slate-100">
              <tr>
                <th className="px-4 py-3 font-semibold">DPDP Section</th>
                <th className="px-4 py-3 font-semibold">Right</th>
                <th className="px-4 py-3 font-semibold">How to Exercise on CONAN AI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8 text-slate-300">
              <tr>
                <td className="font-mono-tabular px-4 py-3 text-slate-200">Section 11</td>
                <td className="px-4 py-3 font-medium text-white">Access to Data</td>
                <td className="px-4 py-3">
                  View profile &amp; chats inside the workspace, or request an account summary below.
                </td>
              </tr>
              <tr>
                <td className="font-mono-tabular px-4 py-3 text-slate-200">Section 12</td>
                <td className="px-4 py-3 font-medium text-white">Correction &amp; Erasure</td>
                <td className="px-4 py-3">
                  Edit class/name or clear chats in Account Settings, or request full account
                  erasure below.
                </td>
              </tr>
              <tr>
                <td className="font-mono-tabular px-4 py-3 text-slate-200">Section 13</td>
                <td className="px-4 py-3 font-medium text-white">Grievance Redressal</td>
                <td className="px-4 py-3">
                  Submit a formal grievance to our Grievance Officer; acknowledged within 7 business
                  days.
                </td>
              </tr>
              <tr>
                <td className="font-mono-tabular px-4 py-3 text-slate-200">Section 14</td>
                <td className="px-4 py-3 font-medium text-white">Nomination</td>
                <td className="px-4 py-3">
                  Register an authorised nominee via the Data Principal Request Desk below.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="request-form" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Submit a Data Principal Rights Request
        </h2>
        <p>
          Complete this form to generate a structured DPDP request reference and send it directly to
          our Grievance &amp; Data Protection Desk (
          <a
            href={`mailto:${SITE_LEGAL_CONFIG.grievanceEmail}`}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            {SITE_LEGAL_CONFIG.grievanceEmail}
          </a>
          ).
        </p>

        <form
          onSubmit={handlePrepareRequest}
          className="space-y-4 rounded-2xl border border-white/10 bg-[#070b18] p-6"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="dpdp-name" className="block text-xs font-medium text-slate-300">
                Full Name
              </label>
              <input
                id="dpdp-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Student or parent full name"
                className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#03050c] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="dpdp-email" className="block text-xs font-medium text-slate-300">
                Registered Account Email
              </label>
              <input
                id="dpdp-email"
                type="email"
                required
                value={accountEmail}
                onChange={(e) => setAccountEmail(e.target.value)}
                placeholder="name@example.com"
                className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#03050c] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="dpdp-role" className="block text-xs font-medium text-slate-300">
                I am submitting as
              </label>
              <select
                id="dpdp-role"
                value={requesterRole}
                onChange={(e) =>
                  setRequesterRole(e.target.value as 'student' | 'parent' | 'nominee')
                }
                className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#03050c] px-3.5 py-2.5 text-sm text-white focus:border-indigo-400 focus:outline-none"
              >
                <option value="student">Account Holder (Data Principal)</option>
                <option value="parent">Parent / Lawful Guardian (Under-18 Student)</option>
                <option value="nominee">Authorised Nominee (Section 14)</option>
              </select>
            </div>

            <div>
              <label htmlFor="dpdp-type" className="block text-xs font-medium text-slate-300">
                DPDP Right / Request Type
              </label>
              <select
                id="dpdp-type"
                value={requestType}
                onChange={(e) => setRequestType(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#03050c] px-3.5 py-2.5 text-sm text-white focus:border-indigo-400 focus:outline-none"
              >
                {DPDP_REQUEST_TYPES.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="dpdp-details" className="block text-xs font-medium text-slate-300">
              Request Details
            </label>
            <textarea
              id="dpdp-details"
              rows={4}
              required
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Specify the data you want to access, correct, or erase..."
              className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#03050c] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
            />
          </div>

          {formError && <p className="text-xs text-rose-300">{formError}</p>}

          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#05060b] transition-colors hover:bg-indigo-100"
          >
            Generate DPDP Request Ticket
          </button>

          {preparedRequest && (
            <div className="mt-4 space-y-3 rounded-xl border border-indigo-400/30 bg-indigo-500/10 p-4 text-sm text-slate-200">
              <p className="font-medium text-white">
                Request Reference Generated:{' '}
                <span className="font-mono-tabular text-indigo-200">
                  {preparedRequest.referenceId}
                </span>
              </p>
              <p className="text-xs leading-6 text-slate-300">
                To verify account ownership securely, send this formatted request from your
                registered email address using the button below, or copy the text and email{' '}
                <span className="text-white">{SITE_LEGAL_CONFIG.grievanceEmail}</span>.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <a
                  href={preparedRequest.mailtoHref}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#05060b] transition-colors hover:bg-indigo-100"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open Email Client &amp; Send</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyBody()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/20 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-white/10"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
                      <span>Copied Request Text</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Formatted Request</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </form>
      </section>

      <section id="escalation" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Grievance Redressal &amp; Escalation to the Data Protection Board of India
        </h2>
        <p>
          In line with Section 13 of the DPDP Act, 2023, our designated Grievance Officer ({' '}
          <strong className="text-white">{SITE_LEGAL_CONFIG.grievanceOfficerName}</strong>) will
          acknowledge formal privacy grievances within 7 business days and work toward timely
          resolution. If you remain unsatisfied after exhausting our internal grievance mechanism,
          you have the statutory right to file a complaint with the{' '}
          <strong className="text-white">Data Protection Board of India</strong> in accordance with
          applicable rules notified by the Central Government.
        </p>
      </section>
    </LegalPageLayout>
  );
}
