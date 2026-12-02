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
  { id: 'scope', label: '1. Scope & Data Fiduciary' },
  { id: 'data-collected', label: '2. Data We Collect' },
  { id: 'purpose', label: '3. Purpose & Lawful Consent' },
  { id: 'children', label: '4. Children’s Privacy (DPDP Sec. 9)' },
  { id: 'adsense', label: '5. Google AdSense & Cookies' },
  { id: 'storage', label: '6. Storage, Security & Retention' },
  { id: 'processors', label: '7. Third-Party Processors' },
  { id: 'rights', label: '8. Your Rights (DPDP Sec. 11–14)' },
  { id: 'grievance', label: '9. Grievance Officer Contact' },
];

export function PrivacyPolicyPage(props: PageCommonProps) {
  return (
    <LegalPageLayout
      currentView="privacy-policy"
      title="Privacy Policy"
      subtitle="How ConanStudyVerse (CONAN AI) collects, uses, protects, and deletes personal data in accordance with India’s Digital Personal Data Protection (DPDP) Act, 2023 and Google AdSense transparency requirements."
      metaItems={[
        `Effective: ${SITE_LEGAL_CONFIG.effectiveDate}`,
        `Last Updated: ${SITE_LEGAL_CONFIG.lastUpdated}`,
        `Jurisdiction: ${SITE_LEGAL_CONFIG.jurisdiction}`,
      ]}
      toc={TOC}
      {...props}
    >
      <section id="scope" className="scroll-mt-24 space-y-4">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          1. Scope &amp; Data Fiduciary Identity
        </h2>
        <p>
          This Privacy Policy explains how{' '}
          <strong className="text-white">{SITE_LEGAL_CONFIG.legalEntityName}</strong> (“CONAN AI”,
          “we”, “us”, or “our”), operating the website{' '}
          <strong className="text-white">{SITE_LEGAL_CONFIG.origin}</strong>, acts as a{' '}
          <strong className="text-white">Data Fiduciary</strong> when processing digital personal
          data of students, parents, educators, and visitors (“Data Principals”).
        </p>
        <p>
          This policy is structured in compliance with the{' '}
          <strong className="text-white">
            Digital Personal Data Protection Act, 2023 (DPDP Act)
          </strong>
          , the Information Technology Act, 2000, and the Information Technology (Reasonable
          Security Practices and Procedures and Sensitive Personal Data or Information) Rules, 2011.
        </p>
      </section>

      <section id="data-collected" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          2. Personal Data We Collect
        </h2>
        <p>
          We follow strict data minimization and collect only the information necessary to deliver
          and secure your study workspace:
        </p>
        <ul className="list-disc space-y-2.5 pl-5">
          <li>
            <strong className="text-white">Account &amp; Profile Details:</strong> Name, email
            address, Firebase user identifier, selected school class (Class 6–12 or Competitive
            Exams), school board preference (CBSE, ICSE, State Board), and UI theme preference.
          </li>
          <li>
            <strong className="text-white">Study Workspace Content:</strong> Questions you type,
            saved study conversations, and optional study images or text notes you voluntarily
            upload for explanation.
          </li>
          <li>
            <strong className="text-white">UPI Plan Verification Metadata:</strong> If you upgrade
            to a paid study pass via Google Pay or PhonePe UPI QR, we record only the 12-digit UTR
            reference number, selected plan ID, masked UPI handle (if voluntarily provided), and
            verification timestamp. We <strong className="text-white">never</strong> collect or
            store bank passwords, UPI PINs, debit/credit card numbers, or CVV codes.
          </li>
          <li>
            <strong className="text-white">Essential Technical &amp; Security Data:</strong>{' '}
            Authentication session tokens, rate-limiting timestamps, and error diagnostics required
            to prevent abuse and keep the platform reliable.
          </li>
        </ul>
      </section>

      <section id="purpose" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          3. Purpose Limitation &amp; Lawful Consent (DPDP Section 5 &amp; 6)
        </h2>
        <p>We process your personal data strictly for the following specified purposes:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>Authenticating your student account and preserving your private chat history.</li>
          <li>
            Tailoring academic explanations, formulas, and exam practice to your chosen class and
            board syllabus.
          </li>
          <li>Enforcing daily fair-use study quotas and verifying optional UPI pass upgrades.</li>
          <li>Maintaining platform security, preventing automated abuse, and fulfilling legal duties.</li>
        </ul>
        <p>
          We <strong className="text-white">do not sell, rent, or trade</strong> student personal
          data to third-party data brokers or marketing networks. You may withdraw your consent at
          any time as described in Section 8.
        </p>
      </section>

      <section id="children" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          4. Protection of Children’s Data (DPDP Act Section 9)
        </h2>
        <p>
          Under Section 9 of India’s DPDP Act, 2023, any individual under 18 years of age is
          classified as a child. Because CONAN AI serves school students in Classes 6 through 12, we
          enforce enhanced safeguards:
        </p>
        <ul className="list-disc space-y-2.5 pl-5">
          <li>
            <strong className="text-white">Parental / Guardian Involvement:</strong> Learners under
            18 years of age should create and use accounts with the awareness and verifiable consent
            of a parent or lawful guardian. Parents may contact our Grievance Officer at any time to
            inspect, correct, or erase their child’s account and study data.
          </li>
          <li>
            <strong className="text-white">No Behavioral Tracking or Profiling of Minors:</strong>{' '}
            We do not perform behavioral monitoring, cross-site profiling, or detrimental tracking
            of school students.
          </li>
          <li>
            <strong className="text-white">No Targeted Advertising to Children:</strong> Where
            advertising is displayed on public pages, we strictly restrict configuration to
            child-safe, non-personalized advertising standards.
          </li>
        </ul>
      </section>

      <section id="adsense" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          5. Google AdSense, Cookies &amp; Advertising Disclosures
        </h2>
        <p>
          To help keep core study access free for students, {SITE_LEGAL_CONFIG.domain} may display
          advertisements served by <strong className="text-white">Google AdSense</strong> (Publisher
          ID: <span className="font-mono-tabular text-slate-200">{SITE_LEGAL_CONFIG.adsensePublisherId}</span>).
        </p>
        <ul className="list-disc space-y-2.5 pl-5">
          <li>
            Third-party vendors, including Google, may use cookies or local storage to serve ads and
            measure aggregate ad delivery, frequency capping, and fraud prevention.
          </li>
          <li>
            In keeping with our commitment to school learners and Section 9 of the DPDP Act, we
            configure ad delivery for <strong className="text-white">non-personalized, child-safe
            ads</strong> rather than interest-based behavioral targeting of minors.
          </li>
          <li>
            Visitors can learn how Google uses data from partner sites at{' '}
            <a
              href="https://policies.google.com/technologies/ads"
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
            >
              Google Advertising Privacy &amp; Terms
            </a>{' '}
            and manage ad preferences via{' '}
            <a
              href="https://adssettings.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
            >
              Google Ad Settings
            </a>
            .
          </li>
          <li>
            Essential browser storage is used strictly for Firebase sign-in sessions, theme
            preferences, and remembering your privacy consent selection.
          </li>
        </ul>
      </section>

      <section id="storage" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          6. Data Storage, Security Safeguards &amp; Retention
        </h2>
        <p>
          All traffic between your browser and {SITE_LEGAL_CONFIG.domain} is encrypted via HTTPS
          (TLS). Student profiles and study conversations are stored in Google Cloud Firestore with
          strict owner-only access rules so only your authenticated account can read or write your
          personal study chats. API credentials and Gemini keys are isolated exclusively on our
          server infrastructure and never exposed to browsers.
        </p>
        <p>
          We retain your personal data only for as long as your account remains active or as needed
          to provide the study workspace and comply with applicable Indian accounting or statutory
          requirements. You can clear all saved chats directly inside Account Settings at any time.
        </p>
      </section>

      <section id="processors" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          7. Third-Party Infrastructure &amp; Data Processors
        </h2>
        <p>
          To operate CONAN AI reliably, we rely on established cloud infrastructure providers acting
          as Data Processors:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-white">Google Firebase (Authentication &amp; Firestore):</strong>{' '}
            Secure user sign-in and private database storage.
          </li>
          <li>
            <strong className="text-white">Google Gemini API (Server-Side):</strong> Processes your
            active study question on our backend server to generate academic explanations.
          </li>
          <li>
            <strong className="text-white">Vercel Cloud Hosting:</strong> Serves the website and
            encrypted serverless API endpoints over HTTPS.
          </li>
          <li>
            <strong className="text-white">Google AdSense:</strong> Serves compliant advertising on
            eligible public pages (verified via <span className="font-mono-tabular">/ads.txt</span>).
          </li>
        </ul>
      </section>

      <section id="rights" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          8. Your Rights Under India’s DPDP Act, 2023
        </h2>
        <p>As a Data Principal under Sections 11–14 of the DPDP Act, 2023, you have the right to:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-white">Right to Access (Section 11):</strong> Request a summary
            of the personal data we process about you and the identities of processors with whom it
            is shared.
          </li>
          <li>
            <strong className="text-white">Right to Correction &amp; Erasure (Section 12):</strong>{' '}
            Update inaccurate profile details directly in Settings or request permanent erasure of
            your account and study records.
          </li>
          <li>
            <strong className="text-white">Right to Withdraw Consent (Section 6):</strong> Withdraw
            consent for non-essential processing or close your account at any time.
          </li>
          <li>
            <strong className="text-white">Right to Grievance Redressal (Section 13):</strong> Lodge
            a privacy complaint with our Grievance Officer and escalate unresolved matters to the
            Data Protection Board of India.
          </li>
          <li>
            <strong className="text-white">Right to Nominate (Section 14):</strong> Nominate another
            individual to exercise your data rights in the event of death or incapacity.
          </li>
        </ul>
        <p>
          Submit any request directly through our{' '}
          <a
            href="/dpdp-compliance"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigatePage('dpdp-compliance');
            }}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            DPDP Act 2023 Compliance &amp; Data Rights Center
          </a>
          .
        </p>
      </section>

      <section id="grievance" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          9. Grievance Officer &amp; Policy Updates
        </h2>
        <div className="rounded-2xl border border-white/10 bg-[#070b18] p-5 text-sm leading-7 text-slate-300">
          <p>
            <strong className="text-white">Designated Officer:</strong>{' '}
            {SITE_LEGAL_CONFIG.grievanceOfficerName}
          </p>
          <p>
            <strong className="text-white">Email:</strong>{' '}
            <a
              href={`mailto:${SITE_LEGAL_CONFIG.grievanceEmail}`}
              className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
            >
              {SITE_LEGAL_CONFIG.grievanceEmail}
            </a>
          </p>
          <p>
            <strong className="text-white">Address:</strong> {SITE_LEGAL_CONFIG.postalAddress}
          </p>
          <p>
            <strong className="text-white">Acknowledgment &amp; Resolution:</strong>{' '}
            {SITE_LEGAL_CONFIG.dpdpGrievanceAckSla}
          </p>
        </div>
        <p>
          We may update this Privacy Policy periodically to reflect legal notifications under the
          DPDP Rules or platform improvements. The “Last Updated” date at the top of this page
          always indicates the latest revision.
        </p>
      </section>
    </LegalPageLayout>
  );
}
