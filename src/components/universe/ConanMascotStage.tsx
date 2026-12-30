import { useEffect, useState } from 'react';
import {
  CONAN_MASCOT_EXPRESSION_MAP,
  type ConanMascotExpressionId,
} from '../../data/conanUniverseWalls';
import { getProcessedMascotDataUrl } from '../../lib/mascotCutout';

interface ConanMascotPortraitProps {
  expression: ConanMascotExpressionId;
  className?: string;
  alt?: string;
  animate?: boolean;
}

/**
 * Renders the authentic uploaded CONAN mascot with transparent hair-preserving anime cutout
 * and subtle cool rim light. Falls back cleanly to the original local JPG asset if needed.
 */
export function ConanMascotPortrait({
  expression,
  className = 'h-full w-auto',
  alt,
  animate = true,
}: ConanMascotPortraitProps) {
  const meta = CONAN_MASCOT_EXPRESSION_MAP[expression];
  const [srcUrl, setSrcUrl] = useState<string>(meta.imageUrl);
  const [isProcessed, setIsProcessed] = useState(false);

  useEffect(() => {
    let active = true;
    setIsProcessed(false);
    setSrcUrl(meta.imageUrl);

    void getProcessedMascotDataUrl(expression)
      .then((dataUrl) => {
        if (!active) return;
        setSrcUrl(dataUrl);
        setIsProcessed(true);
      })
      .catch(() => {
        // Keep original local JPG fallback
      });

    return () => {
      active = false;
    };
  }, [expression, meta.imageUrl]);

  return (
    <img
      src={srcUrl}
      alt={alt || `CONAN AI mascot — ${meta.label}`}
      draggable={false}
      referrerPolicy="no-referrer"
      className={`select-none object-contain ${
        isProcessed ? '' : 'mix-blend-screen'
      } ${animate ? 'conan-mascot-breathe' : ''} ${className}`}
    />
  );
}
