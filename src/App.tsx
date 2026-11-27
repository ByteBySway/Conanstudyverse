import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { ConanNavbar } from './components/ConanNavbar';
import { GalaxyHeroSection } from './components/GalaxyHeroSection';
import type { SubjectId } from './types/studyverse';

const SubjectFlashcardsSection = lazy(() =>
  import('./components/SubjectFlashcardsSection').then((m) => ({
    default: m.SubjectFlashcardsSection,
  })),
);

const ConanVisionFooter = lazy(() =>
  import('./components/ConanVisionFooter').then((m) => ({
    default: m.ConanVisionFooter,
  })),
);

function SectionSkeleton({ heightClass }: { heightClass: string }) {
  return (
    <div
      aria-hidden="true"
      className={`w-full bg-[#03050c] ${heightClass}`}
    />
  );
}

export default function App() {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [activeBookSubject, setActiveBookSubject] = useState<SubjectId | null>(null);

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!media) return;
    const sync = () => setReducedMotion(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  const scrollToSection = useCallback(
    (sectionId: string) => {
      const target = document.getElementById(sectionId);
      if (!target) return;
      target.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    },
    [reducedMotion],
  );

  const handleSelectBookSubject = useCallback(
    (subjectId: SubjectId) => {
      setActiveBookSubject(subjectId);
      scrollToSection('subjects');
    },
    [scrollToSection],
  );

  return (
    <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
      <div className="min-h-screen bg-[#03050c] text-[#f5f7ff]">
        <ConanNavbar onNavigateToSection={scrollToSection} />

        <main>
          <GalaxyHeroSection
            reducedMotion={reducedMotion}
            activeBookSubject={activeBookSubject}
            onSelectBookSubject={handleSelectBookSubject}
            onGoWithConan={() => scrollToSection('subjects')}
          />

          <Suspense fallback={<SectionSkeleton heightClass="min-h-[720px]" />}>
            <SubjectFlashcardsSection
              reducedMotion={reducedMotion}
              highlightedBookSubject={activeBookSubject}
            />
          </Suspense>

          <Suspense fallback={<SectionSkeleton heightClass="min-h-[380px]" />}>
            <ConanVisionFooter reducedMotion={reducedMotion} />
          </Suspense>
        </main>
      </div>
    </MotionConfig>
  );
}
