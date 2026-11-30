import { memo, useState } from 'react';
import { Check, Copy, Crown, FileText, Maximize2, RefreshCw } from 'lucide-react';
import type { ConanMessage } from '../types/conan';
import { ConanLogoMark } from './ConanLogoMark';
import { ConanMarkdownRenderer } from './ConanMarkdownRenderer';

interface ChatMessageRowProps {
  message: ConanMessage;
  isLastAssistant: boolean;
  localImagePreviewUrl?: string;
  onRegenerate: (message: ConanMessage) => void;
  onPreviewImage: (src: string, name: string) => void;
  onCreateVisualNotes: (sourceContent: string) => void;
}

export const ChatMessageRow = memo(function ChatMessageRow({
  message,
  isLastAssistant,
  localImagePreviewUrl,
  onRegenerate,
  onPreviewImage,
  onCreateVisualNotes,
}: ChatMessageRowProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked cleanly ignored
    }
  };

  if (message.role === 'user') {
    return (
      <div className="flex justify-end [content-visibility:auto] [contain-intrinsic-size:auto_84px]">
        <div className="max-w-[88%] rounded-2xl border border-white/12 bg-white/[0.08] px-4 py-3 text-sm leading-relaxed text-white sm:max-w-[76%]">
          {localImagePreviewUrl && (
            <button
              type="button"
              onClick={() =>
                onPreviewImage(localImagePreviewUrl, message.attachmentName || 'Uploaded photo')
              }
              className="group relative mb-2.5 block overflow-hidden rounded-xl border border-white/15 bg-black/40 text-left focus:outline-none focus:ring-2 focus:ring-indigo-400"
              aria-label={`View full photo ${message.attachmentName || ''}`}
            >
              <img
                src={localImagePreviewUrl}
                alt={message.attachmentName || 'Uploaded study photo'}
                loading="lazy"
                decoding="async"
                className="max-h-56 w-auto max-w-full rounded-xl object-contain transition-transform duration-200 group-hover:scale-[1.02]"
              />
              <span className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2 py-1 text-[10px] font-medium text-white opacity-90">
                <Maximize2 className="h-3 w-3" aria-hidden="true" />
                Zoom
              </span>
            </button>
          )}
          {message.attachmentName && !localImagePreviewUrl && (
            <div className="mb-2 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1 text-[11px] text-indigo-200">
              <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{message.attachmentName}</span>
            </div>
          )}
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3.5 [content-visibility:auto] [contain-intrinsic-size:auto_180px]">
      <ConanLogoMark
        framed={false}
        className="mt-1 h-8 w-8 rounded-full border border-indigo-300/30 shadow-[0_0_14px_rgba(124,107,242,0.18)]"
      />
      <div className="min-w-0 flex-1">
        <ConanMarkdownRenderer content={message.content} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-indigo-300" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>

          {isLastAssistant && (
            <button
              type="button"
              onClick={() => onRegenerate(message)}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-indigo-300/35 hover:text-white"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Regenerate</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onCreateVisualNotes(message.content)}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-amber-300/25 bg-amber-400/[0.08] px-2.5 py-1 text-[11px] font-medium text-amber-200 transition-colors hover:border-amber-300/50 hover:bg-amber-400/15 hover:text-amber-100"
          >
            <Crown className="h-3 w-3 text-amber-300" aria-hidden="true" />
            <span>Make Notes Image</span>
          </button>
        </div>
      </div>
    </div>
  );
});
