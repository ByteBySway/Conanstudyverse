import type { PublicPageView } from '../../lib/seo';
import { SITE_LEGAL_CONFIG } from '../../lib/siteConfig';
import { LegalPageLayout } from '../LegalPageLayout';

interface PageCommonProps {
  isSignedIn: boolean;
  onNavigatePage: (view: PublicPageView) => void;
  onNavigateHomeSection: (sectionId: string) => void;
  onOpenWorkspace: () => void;
}

export function DisclaimerPage(props: PageCommonProps) {
  return (
    <LegalPageLayout
      currentView="disclaimer"
      title="Academic & Content Disclaimer"
      subtitle="Important guidance for students, parents, and educators on how to use CONAN AI responsibly alongside official textbooks and school instruction."
      metaItems={[
        `Effective: ${SITE_LEGAL_CONFIG.effectiveDate}`,
        SITE_LEGAL_CONFIG.legalEntityName,
      ]}
      {...props}
    >
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Educational Purpose Only
        </h2>
        <p>
          All explanations, worked numericals, revision notes, and practice questions provided on{' '}
          <strong className="text-white">{SITE_LEGAL_CONFIG.origin}</strong> are intended strictly
          for supplementary educational learning and conceptual clarity. CONAN AI does not replace
          certified school teachers, official NCERT or state textbooks, or formal academic
          counseling.
        </p>
      </section>

      <section className="space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          No Official Affiliation with Examination Boards
        </h2>
        <p>
          CONAN AI is an independent educational technology platform. We are not affiliated with,
          endorsed by, or officially connected to the Central Board of Secondary Education (CBSE),
          Council for the Indian School Certificate Examinations (CISCE / ICSE), National Council of
          Educational Research and Training (NCERT), National Testing Agency (NTA), or any State
          Education Board. All syllabus names are used purely for educational reference.
        </p>
      </section>

      <section className="space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Textbook Verification &amp; Accuracy
        </h2>
        <p>
          While our study engine is configured to prioritize factual precision, step-by-step
          derivations, and syllabus alignment, automated systems can occasionally misread unclear
          handwriting or introduce calculation mistakes. Students preparing for school tests and
          board exams should always cross-check key formulas, definitions, diagrams, and latest
          syllabus circulars directly against official board publications.
        </p>
      </section>

      <section className="space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          External Links &amp; Advertising Notice
        </h2>
        <p>
          Pages on {SITE_LEGAL_CONFIG.domain} may reference external educational resources or display
          third-party advertisements through Google AdSense. We do not control the content of
          external websites and encourage students and parents to review third-party privacy terms
          independently. To report any inaccurate explanation or inappropriate ad placement, please
          reach out via our{' '}
          <a
            href="/contact"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigatePage('contact');
            }}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            Contact Us
          </a>{' '}
          page.
        </p>
      </section>
    </LegalPageLayout>
  );
}
