import { memo, useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';

type CursorIntent = 'default' | 'pointer' | 'open-book' | 'flip-page' | 'watch' | 'card';

const INTENT_LABELS: Record<CursorIntent, string> = {
  default: '',
  pointer: '',
  'open-book': 'OPEN',
  'flip-page': 'FLIP',
  watch: 'PLAY',
  card: 'VIEW',
};

export const CustomCursor = memo(function CustomCursor() {
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [intent, setIntent] = useState<CursorIntent>('default');
  const visibleRef = useRef(false);
  const intentRef = useRef<CursorIntent>('default');

  const rawX = useMotionValue(-100);
  const rawY = useMotionValue(-100);

  const ringX = useSpring(rawX, { stiffness: 360, damping: 28, mass: 0.45 });
  const ringY = useSpring(rawY, { stiffness: 360, damping: 28, mass: 0.45 });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    const desktopViewport = window.matchMedia('(min-width: 768px)').matches;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!finePointer || !desktopViewport || reducedMotion) return;

    setEnabled(true);
    document.body.classList.add('has-custom-cursor');

    const resolveIntent = (target: EventTarget | null): CursorIntent => {
      if (!(target instanceof Element)) return 'default';
      const customEl = target.closest('[data-cursor]');
      if (customEl) {
        const attr = customEl.getAttribute('data-cursor') as CursorIntent | null;
        if (attr && attr in INTENT_LABELS) return attr;
      }
      if (target.closest('button, a, [role="button"], input, select')) {
        return 'pointer';
      }
      return 'default';
    };

    const onMouseMove = (e: MouseEvent) => {
      rawX.set(e.clientX);
      rawY.set(e.clientY);
      if (!visibleRef.current) {
        visibleRef.current = true;
        setVisible(true);
      }
      const nextIntent = resolveIntent(e.target);
      if (intentRef.current !== nextIntent) {
        intentRef.current = nextIntent;
        setIntent(nextIntent);
      }
    };

    const onMouseDown = () => setPressed(true);
    const onMouseUp = () => setPressed(false);
    const onMouseLeave = () => {
      visibleRef.current = false;
      setVisible(false);
    };
    const onMouseEnter = () => {
      visibleRef.current = true;
      setVisible(true);
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    document.addEventListener('mouseleave', onMouseLeave);
    document.addEventListener('mouseenter', onMouseEnter);

    return () => {
      document.body.classList.remove('has-custom-cursor');
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('mouseleave', onMouseLeave);
      document.removeEventListener('mouseenter', onMouseEnter);
    };
  }, [rawX, rawY]);

  if (!enabled || !visible) return null;

  const label = INTENT_LABELS[intent];
  const hasLabel = label.length > 0;
  const isPointer = intent === 'pointer';

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[100] overflow-hidden">
      {/* Outer Champagne Gold Ring */}
      <motion.div
        style={{
          x: ringX,
          y: ringY,
          translateX: '-50%',
          translateY: '-50%',
        }}
        animate={{
          width: hasLabel ? 46 : isPointer ? 30 : 20,
          height: hasLabel ? 46 : isPointer ? 30 : 20,
          scale: pressed ? 0.86 : 1,
          borderColor: hasLabel || isPointer ? 'rgba(229, 193, 88, 0.95)' : 'rgba(229, 193, 88, 0.55)',
          backgroundColor: hasLabel ? 'rgba(229, 193, 88, 0.16)' : 'rgba(229, 193, 88, 0.03)',
        }}
        transition={{ type: 'spring', stiffness: 380, damping: 26 }}
        className="absolute left-0 top-0 flex items-center justify-center rounded-full border"
      >
        {hasLabel && (
          <span className="font-mono-tabular text-[8px] font-semibold tracking-[0.14em] text-[#f8e7b0]">
            {label}
          </span>
        )}
      </motion.div>

      {/* Center Precision Dot */}
      {!hasLabel && (
        <motion.div
          style={{
            x: rawX,
            y: rawY,
            translateX: '-50%',
            translateY: '-50%',
          }}
          animate={{
            scale: pressed ? 1.4 : isPointer ? 0.6 : 1,
          }}
          className="absolute left-0 top-0 h-1.5 w-1.5 rounded-full bg-[#e5c158]"
        />
      )}
    </div>
  );
});
