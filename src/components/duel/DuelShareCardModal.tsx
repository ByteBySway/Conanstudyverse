import { useEffect, useRef, useState } from 'react';
import { Check, Download, Share2, X } from 'lucide-react';
import type { DuelView } from '../../types/duel';

interface DuelShareCardModalProps {
  open: boolean;
  onClose: () => void;
  mode: 'invite' | 'result';
  duel: DuelView;
  shareUrl: string;
}

export function DuelShareCardModal({
  open,
  onClose,
  mode,
  duel,
  shareUrl,
}: DuelShareCardModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 1080;
    const h = 1080;
    canvas.width = w;
    canvas.height = h;

    // Deep navy / obsidian background
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#04070f');
    bg.addColorStop(0.55, '#091229');
    bg.addColorStop(1, '#050812');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle controlled electric-blue glow
    const glow = ctx.createRadialGradient(w * 0.82, h * 0.16, 40, w * 0.82, h * 0.16, 460);
    glow.addColorStop(0, 'rgba(59, 130, 246, 0.24)');
    glow.addColorStop(1, 'rgba(59, 130, 246, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Crisp outer hairline frame
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 48, w - 96, h - 96);

    // Brand wordmark
    ctx.fillStyle = '#60a5fa';
    ctx.font = '600 28px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText('CONAN AI  ·  CONAN DUEL', 96, 130);

    // Headline
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 68px "Space Grotesk", system-ui, sans-serif';
    if (mode === 'invite') {
      ctx.fillText('Challenge Accepted?', 96, 260);
    } else if (duel.result?.isDraw) {
      ctx.fillText('It’s a Draw!', 96, 260);
    } else {
      ctx.fillText('Duel Complete', 96, 260);
    }

    // Subject & Class subtitle
    ctx.fillStyle = '#93c5fd';
    ctx.font = '500 34px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(
      `${duel.classLevel}  ·  ${duel.subject}  ·  ${duel.difficulty}`,
      96,
      328,
    );

    ctx.fillStyle = '#94a3b8';
    ctx.font = '400 28px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`Topic: ${duel.chapter.slice(0, 48)}`, 96, 376);

    // Divider line
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(96, 424);
    ctx.lineTo(w - 96, 424);
    ctx.stroke();

    if (mode === 'invite') {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '500 40px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`${duel.createdByName} challenged you to`, 96, 540);
      ctx.fillText('a 5-question study battle.', 96, 598);

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(96, 668, w - 192, 160);
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.35)';
      ctx.strokeRect(96, 668, w - 192, 160);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 26px "JetBrains Mono", monospace';
      ctx.fillText('5 QUESTIONS   ·   25S EACH   ·   MAX 600 PTS', 142, 740);
      ctx.fillStyle = '#60a5fa';
      ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Same questions · Fair server scoring · Instant explanations', 142, 790);
    } else {
      const p1 = duel.participants[0];
      const p2 = duel.participants[1];
      const drawPlayerRow = (y: number, name: string, score: number | null, correct: number | null, isWin: boolean) => {
        ctx.fillStyle = isWin ? 'rgba(59, 130, 246, 0.16)' : 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(96, y, w - 192, 148);
        ctx.strokeStyle = isWin ? 'rgba(96, 165, 250, 0.65)' : 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = isWin ? 3 : 2;
        ctx.strokeRect(96, y, w - 192, 148);

        ctx.fillStyle = isWin ? '#bfdbfe' : '#f1f5f9';
        ctx.font = '600 40px "Space Grotesk", system-ui, sans-serif';
        ctx.fillText(name.slice(0, 20), 136, y + 66);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '400 24px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(
          `${isWin ? 'WINNER  ·  ' : ''}${correct ?? 0}/${duel.questionCount} correct`,
          136,
          y + 112,
        );

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 62px "JetBrains Mono", monospace';
        const scoreStr = String(score ?? 0);
        const textW = ctx.measureText(scoreStr).width;
        ctx.fillText(scoreStr, w - 136 - textW, y + 92);
      };

      if (p1) {
        const p1Win = !duel.result?.isDraw && duel.result?.winnerRole === p1.role;
        drawPlayerRow(484, p1.displayName, p1.score, p1.correctCount, p1Win);
      }
      if (p2) {
        const p2Win = !duel.result?.isDraw && duel.result?.winnerRole === p2.role;
        drawPlayerRow(662, p2.displayName, p2.score, p2.correctCount, p2Win);
      }
    }

    // Footer URL (zero PII)
    ctx.fillStyle = '#64748b';
    ctx.font = '500 26px "JetBrains Mono", monospace';
    ctx.fillText('conanstudy.co.in/duel', 96, h - 102);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '400 24px "Plus Jakarta Sans", system-ui, sans-serif';
    const shortId = duel.id.toUpperCase();
    ctx.fillText(shortId, w - 96 - ctx.measureText(shortId).width, h - 102);
  }, [open, mode, duel]);

  if (!open) return null;

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `conan-duel-${duel.id}-${mode}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2000);
  };

  const handleShare = async () => {
    const text =
      mode === 'invite'
        ? `${duel.createdByName} challenged you to a ${duel.classLevel} ${duel.subject} duel on CONAN AI! Can you beat them?\n${shareUrl}`
        : `Just finished a ${duel.classLevel} ${duel.subject} CONAN DUEL! Challenge me next:\n${shareUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'CONAN DUEL', text, url: shareUrl });
        return;
      } catch {
        // fallback copy
      }
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02040a]/90 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Share CONAN DUEL Card"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#090e1b] p-5 text-slate-100">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-white">
            {mode === 'invite' ? 'Share Challenge Card' : 'Share Result Card'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Close share card"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-white/10 bg-[#04070f]">
          <canvas ref={canvasRef} className="block h-auto w-full" />
        </div>

        <p className="mt-3 text-xs text-slate-400">
          Privacy-safe card — shows only player display names and duel scores, never email addresses.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-4 text-sm font-medium text-white transition-colors hover:bg-white/[0.09]"
          >
            {downloaded ? <Check className="h-4 w-4 text-emerald-400" /> : <Download className="h-4 w-4" />}
            <span>{downloaded ? 'Saved' : 'Save PNG'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
          >
            <Share2 className="h-4 w-4" />
            <span>Share</span>
          </button>
        </div>
      </div>
    </div>
  );
}
