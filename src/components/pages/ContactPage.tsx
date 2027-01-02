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

const CONTACT_TOPICS = [
  'General & Academic Support',
  'Account Sign-In or Technical Issue',
  'UPI Billing / UTR Verification',
  'Academic Content Correction / Feedback',
  'Privacy & DPDP Act 2023 Grievance',
  'School / Educator Inquiry',
];

export function ContactPage(props: PageCommonProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState(CONTACT_TOPICS[0]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [ticket, setTicket] = useState<{
    id: string;
    mailtoHref: string;
    summaryText: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanMsg = message.trim();

    if (cleanName.length < 2) {
      setError('Please enter your name (at least 2 characters).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address so we can reply.');
      return;
    }
    if (cleanMsg.length < 10) {
      setError('Please describe your question or issue in at least 10 characters.');
      return;
    }

    const id = `SUP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;

    const subject = `[${id}] ${topic} — CONAN AI`;
    const summaryText = [
      `CONAN AI Support Inquiry (${SITE_LEGAL_CONFIG.domain})`,
      `Reference ID: ${id}`,
      `Category: ${topic}`,
      `From: ${cleanName} <${cleanEmail}>`,
      '',
      cleanMsg,
    ].join('\n');

    const mailtoHref = `mailto:${SITE_LEGAL_CONFIG.supportEmail}?subject=${encodeURIComponent(
      subject,
    )}&body=${encodeURIComponent(summaryText)}`;

    setTicket({ id, mailtoHref, summaryText });
  };

  const handleCopy = async () => {
    if (!ticket) return;
    try {
      await navigator.clipboard.writeText(ticket.summaryText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <LegalPageLayout
      currentView="contact"
      title="Contact Us"
      subtitle="Reach our student support team, academic content review desk, UPI billing helpdesk, or India DPDP Act Grievance Officer directly."
      metaItems={[
        `Response Window: ${SITE_LEGAL_CONFIG.responseSla}`,
        `Support: ${SITE_LEGAL_CONFIG.supportEmail}`,
        SITE_LEGAL_CONFIG.jurisdiction,
      ]}
      {...props}
    >
      {/* Direct Official Channels */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-[#070b18] p-5">
          <h2 className="font-display text-base font-semibold text-white">
            Student Support &amp; Billing Desk
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            For account help, study workspace feedback, or Google Pay / PhonePe UTR verification.
          </p>
          <p className="mt-3 text-sm">
            <a
              href={`mailto:${SITE_LEGAL_CONFIG.supportEmail}`}
              className="font-medium text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
            >
              {SITE_LEGAL_CONFIG.supportEmail}
            </a>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Mon–Sat · 10:00 AM – 7:00 PM IST · Typical reply within {SITE_LEGAL_CONFIG.responseSla}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#070b18] p-5">
          <h2 className="font-display text-base font-semibold text-white">
            DPDP Act Grievance Officer (India)
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            {SITE_LEGAL_CONFIG.grievanceOfficerName}. For parental consent requests, data erasure,
            or privacy complaints under India’s DPDP Act, 2023.
          </p>
          <p className="mt-3 text-sm">
            <a
              href={`mailto:${SITE_LEGAL_CONFIG.grievanceEmail}`}
              className="font-medium text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
            >
              {SITE_LEGAL_CONFIG.grievanceEmail}
            </a>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            <a
              href="/dpdp-compliance"
              onClick={(e) => {
                e.preventDefault();
                props.onNavigatePage('dpdp-compliance');
              }}
              className="text-slate-300 underline underline-offset-2 hover:text-white"
            >
              Open formal DPDP Data Rights Form
            </a>
          </p>
        </div>
      </section>

      {/* Structured Contact Form */}
      <section className="space-y-4 border-t border-white/10 pt-8">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            Send Us a Message
          </h2>
          <p className="mt-2 text-sm leading-7 text-slate-400">
            Fill in your details below to generate a tracked support reference and dispatch your
            message straight to our inbox.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-white/10 bg-[#070b18] p-6"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="contact-name" className="block text-xs font-medium text-slate-300">
                Your Name
              </label>
              <input
                id="contact-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
                className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#03050c] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="contact-email" className="block text-xs font-medium text-slate-300">
                Email Address
              </label>
              <input
                id="contact-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#03050c] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="contact-topic" className="block text-xs font-medium text-slate-300">
              Subject Category
            </label>
            <select
              id="contact-topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#03050c] px-3.5 py-2.5 text-sm text-white focus:border-indigo-400 focus:outline-none"
            >
              {CONTACT_TOPICS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="contact-message" className="block text-xs font-medium text-slate-300">
              Message
            </label>
            <textarea
              id="contact-message"
              rows={5}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Include your class, question, or 12-digit UPI UTR reference if reporting a billing issue..."
              className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#03050c] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
            />
          </div>

          {error && <p className="text-xs text-rose-300">{error}</p>}

          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#05060b] transition-colors hover:bg-indigo-100"
          >
            Prepare Support Inquiry
          </button>

          {ticket && (
            <div className="mt-4 space-y-3 rounded-xl border border-indigo-400/30 bg-indigo-500/10 p-4 text-sm text-slate-200">
              <p className="font-medium text-white">
                Support Reference Ready:{' '}
                <span className="font-mono-tabular text-indigo-200">{ticket.id}</span>
              </p>
              <p className="text-xs leading-6 text-slate-300">
                Click below to send this inquiry via your email app, or copy the formatted message
                and email <span className="text-white">{SITE_LEGAL_CONFIG.supportEmail}</span>.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <a
                  href={ticket.mailtoHref}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#05060b] transition-colors hover:bg-indigo-100"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Send via Email</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/20 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-white/10"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
                      <span>Copied Message</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Inquiry Text</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </form>
      </section>

      <section className="space-y-2 border-t border-white/10 pt-8 text-sm text-slate-400">
        <p>
          <strong className="text-slate-200">Founder &amp; Lead Developer:</strong>{' '}
          {SITE_LEGAL_CONFIG.founderName}{' '}
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>{' '}
          <a
            href="/about#founder"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigatePage('about');
            }}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            Read founder note
          </a>
        </p>
        <p>
          <strong className="text-slate-200">Operating Entity:</strong>{' '}
          {SITE_LEGAL_CONFIG.legalEntityName} · {SITE_LEGAL_CONFIG.postalAddress}
        </p>
      </section>
    </LegalPageLayout>
  );
}
