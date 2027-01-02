import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useJourneyMotionPrefs } from '../../lib/devicePerf';

export interface LightOrigin {
  x: number;
  y: number;
}

interface ActiveFlight {
  id: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  lite: boolean;
}

interface JourneyTransitionContextValue {
  /**
   * Launches the travelling point of light from the last tapped point (or Earth center),
   * switches the route promptly so history/back always stay snappy, and expands
   * the next page out of the light point in under 0.8s.
   */
  transitionTo: (navigateFn: () => void, origin?: LightOrigin | null) => void;
  isTransitioning: boolean;
}

const JourneyTransitionContext = createContext<JourneyTransitionContextValue>({
  transitionTo: (navigateFn) => navigateFn(),
  isTransitioning: false,
});

export function useJourneyTransition(): JourneyTransitionContextValue {
  return useContext(JourneyTransitionContext);
}

const FLIGHT_DURATION_MS = 620; // Always strictly under 0.8s
const NAV_SWAP_DELAY_MS = 150;
const LITE_DURATION_MS = 220;

export function JourneyTransitionProvider({ children }: { children: ReactNode }) {
  const { liteEffects } = useJourneyMotionPrefs();
  const [flight, setFlight] = useState<ActiveFlight | null>(null);
  const lastPointerRef = useRef<LightOrigin | null>(null);
  const timersRef = useRef<number[]>([]);
  const seqRef = useRef(0);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => {
    const capturePointer = (event: PointerEvent) => {
      if (event.clientX > 0 || event.clientY > 0) {
        lastPointerRef.current = { x: event.clientX, y: event.clientY };
      }
    };
    window.addEventListener('pointerdown', capturePointer, { passive: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', capturePointer, true);
      clearTimers();
    };
  }, [clearTimers]);

  // Cancel any in-flight overlay immediately on browser Back/Forward so popstate feels instant
  useEffect(() => {
    const handlePop = () => {
      clearTimers();
      setFlight(null);
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, [clearTimers]);

  const transitionTo = useCallback(
    (navigateFn: () => void, explicitOrigin?: LightOrigin | null) => {
      if (typeof window === 'undefined') {
        navigateFn();
        return;
      }

      clearTimers();
      const id = ++seqRef.current;
      const vw = window.innerWidth || 360;
      const vh = window.innerHeight || 640;
      const start = explicitOrigin ?? lastPointerRef.current ?? { x: vw * 0.5, y: vh * 0.48 };

      if (liteEffects) {
        setFlight({
          id,
          fromX: vw * 0.5,
          fromY: vh * 0.5,
          toX: vw * 0.5,
          toY: vh * 0.5,
          lite: true,
        });
        navigateFn();
        const doneId = window.setTimeout(() => {
          setFlight((curr) => (curr?.id === id ? null : curr));
        }, LITE_DURATION_MS);
        timersRef.current.push(doneId);
        return;
      }

      setFlight({
        id,
        fromX: start.x,
        fromY: start.y,
        toX: vw * 0.5,
        toY: vh * 0.44,
        lite: false,
      });

      const swapId = window.setTimeout(() => {
        navigateFn();
      }, NAV_SWAP_DELAY_MS);

      const doneId = window.setTimeout(() => {
        setFlight((curr) => (curr?.id === id ? null : curr));
      }, FLIGHT_DURATION_MS);

      timersRef.current.push(swapId, doneId);
    },
    [clearTimers, liteEffects],
  );

  return (
    <JourneyTransitionContext.Provider value={{ transitionTo, isTransitioning: Boolean(flight) }}>
      {children}

      {flight && (
        <div
          key={flight.id}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[90] overflow-hidden"
        >
          {flight.lite ? (
            <div className="absolute inset-0 animate-[conan-lite-fade_220ms_ease-out_forwards] bg-[#050814]" />
          ) : (
            <>
              {/* Deep cosmic veil that lets the next page emerge cleanly out of the light */}
              <div className="absolute inset-0 animate-[conan-journey-veil_620ms_cubic-bezier(0.22,1,0.36,1)_forwards] bg-[#03050c]" />

              {/* Expanding blue-violet light bloom centred where the spark lands */}
              <div
                className="absolute h-28 w-28 animate-[conan-journey-bloom_620ms_cubic-bezier(0.22,1,0.36,1)_forwards] rounded-full will-change-[transform,opacity]"
                style={{
                  left: `${flight.toX}px`,
                  top: `${flight.toY}px`,
                  background:
                    'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(129,140,248,0.6) 28%, rgba(139,92,246,0.22) 54%, transparent 72%)',
                }}
              />

              {/* Single crisp white-indigo travelling point of light */}
              <div
                className="absolute h-2.5 w-2.5 animate-[conan-journey-beacon_620ms_cubic-bezier(0.22,1,0.36,1)_forwards] rounded-full bg-white shadow-[0_0_16px_5px_rgba(129,140,248,0.85),0_0_32px_10px_rgba(56,189,248,0.35)] will-change-[transform,opacity]"
                style={{
                  left: `${flight.toX}px`,
                  top: `${flight.toY}px`,
                  ['--beacon-dx' as string]: `${flight.fromX - flight.toX}px`,
                  ['--beacon-dy' as string]: `${flight.fromY - flight.toY}px`,
                }}
              />
            </>
          )}
        </div>
      )}
    </JourneyTransitionContext.Provider>
  );
}
