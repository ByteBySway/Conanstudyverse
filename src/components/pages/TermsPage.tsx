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
  { id: 'acceptance', label: '1. Acceptance of Terms' },
  { id: 'eligibility', label: '2. Student Eligibility & Accounts' },
  { id: 'acceptable-use', label: '3. Acceptable Academic Use' },
  { id: 'plans-upi', label: '4. Study Plans & UPI Billing' },
  { id: 'ip', label: '5. Intellectual Property' },
  { id: 'liability', label: '6. Service Availability & Liability' },
  { id: 'law', label: '7. Governing Law (India)' },
];

export function TermsPage(props: PageCommonProps) {
  return (
    <LegalPageLayout
      currentView="terms"
      title="Terms of Service"
      subtitle="Clear, plain-language terms governing your use of CONAN AI study tools, fair-use quotas, and optional UPI study passes."
      metaItems={[
        `Effective: ${SITE_LEGAL_CONFIG.effectiveDate}`,
        `Entity: ${SITE_LEGAL_CONFIG.legalEntityName}`,
        `Governing Law: ${SITE_LEGAL_CONFIG.jurisdiction}`,
      ]}
      toc={TOC}
      {...props}
    >
      <section id="acceptance" className="scroll-mt-24 space-y-4">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          1. Acceptance of Terms
        </h2>
        <p>
          By accessing or using <strong className="text-white">{SITE_LEGAL_CONFIG.origin}</strong>{' '}
          and the CONAN AI study workspace, you agree to these Terms of Service and our{' '}
          <a
            href="/privacy-policy"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigatePage('privacy-policy');
            }}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            Privacy Policy
          </a>
          . If you do not agree with these terms, please discontinue using the platform.
        </p>
      </section>

      <section id="eligibility" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          2. Student Eligibility &amp; Account Responsibility
        </h2>
        <p>
          CONAN AI is built for students in Classes 6–12, competitive exam learners, parents, and
          educators. If you are under 18 years of age, you represent that you are using the platform
          with the consent and supervision of a parent or legal guardian. You are responsible for
          keeping your sign-in credentials confidential and for activity occurring under your
          account.
        </p>
      </section>

      <section id="acceptable-use" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          3. Acceptable Academic Use
        </h2>
        <p>You agree to use CONAN AI responsibly for genuine study and learning. You may not:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Use the platform to cheat during live proctored examinations or submit automated output
            in violation of your school or board’s academic honesty rules.
          </li>
          <li>
            Attempt to bypass daily fair-use limits, scrape API endpoints, reverse-engineer server
            routes, or disrupt platform availability for other students.
          </li>
          <li>
            Upload unlawful, harmful, abusive, or copyrighted textbook dumps that violate Indian law
            or third-party intellectual property rights.
          </li>
        </ul>
      </section>

      <section id="plans-upi" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          4. Free Tier, Opt-In Trial &amp; Transparent UPI Billing
        </h2>
        <p>
          CONAN AI provides a permanently free daily starter tier alongside an optional 7-day trial
          and paid study passes (Monthly, 3-Month, and Annual) priced in Indian Rupees (INR).
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-white">Zero Auto-Debit:</strong> Optional paid passes are
            one-time Google Pay or PhonePe UPI transfers. We never enroll students in silent
            recurring auto-debits, and expired trials revert cleanly to the Free Starter tier.
          </li>
          <li>
            <strong className="text-white">Fair-Use Quotas:</strong> Daily and period turn limits
            are published transparently inside the Plans modal so every student experiences fast,
            reliable response times.
          </li>
          <li>
            <strong className="text-white">Billing Support &amp; Discrepancies:</strong> If a valid
            UPI payment (with a verified 12-digit UTR reference) is not activated within 24 hours or
            was paid in duplicate by mistake, contact{' '}
            <a
              href={`mailto:${SITE_LEGAL_CONFIG.supportEmail}`}
              className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
            >
              {SITE_LEGAL_CONFIG.supportEmail}
            </a>{' '}
            with your UTR number for prompt verification or refund resolution.
          </li>
        </ul>
      </section>

      <section id="ip" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          5. Intellectual Property
        </h2>
        <p>
          The CONAN AI brand, website design, visual assets, and platform source code belong to{' '}
          {SITE_LEGAL_CONFIG.legalEntityName}. You retain full ownership of the questions and study
          notes you enter into your private workspace, and you may copy or export explanations
          generated for your personal study and exam revision.
        </p>
      </section>

      <section id="liability" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          6. Educational Nature &amp; Limitation of Liability
        </h2>
        <p>
          CONAN AI is provided on an “as-is” and “as-available” educational basis. While we strive
          for accuracy across NCERT, CBSE, ICSE, and State Board concepts, automated explanations
          can occasionally contain errors. Please read our{' '}
          <a
            href="/disclaimer"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigatePage('disclaimer');
            }}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            Academic Disclaimer
          </a>{' '}
          and always verify critical exam formulas with your prescribed textbook. To the maximum
          extent permitted under Indian law, {SITE_LEGAL_CONFIG.legalEntityName} is not liable for
          indirect academic outcomes or exam scores.
        </p>
      </section>

      <section id="law" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          7. Governing Law &amp; Contact
        </h2>
        <p>
          These Terms of Service are governed by the laws of the Republic of India. Questions
          regarding these terms may be sent to{' '}
          <a
            href={`mailto:${SITE_LEGAL_CONFIG.supportEmail}`}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            {SITE_LEGAL_CONFIG.supportEmail}
          </a>
          .
        </p>
      </section>
    </LegalPageLayout>
  );
}
