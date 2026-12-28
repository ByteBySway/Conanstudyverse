import { memo, useEffect, useState, type KeyboardEvent } from 'react';
import {
  Check,
  Copy,
  Crown,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Maximize2,
  Pencil,
  RefreshCw,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { ConanResearch, ConanVoice } from '../lib/conanCore';
import type { ConanMessage } from '../types/conan';
import { ConanLogoMark } from './ConanLogoMark';
import { ConanMarkdownRenderer } from './ConanMarkdownRenderer';

interface ChatMessageRowProps {
  message: ConanMessage;
  isLastAssistant: boolean;
  isStreaming?: boolean;
  localImagePreviewUrl?: string;
  onRegenerate: (message: ConanMessage) => void;
  onEditUserMessage?: (message: ConanMessage, nextText: string) => void;
  onPreviewImage: (src: string, name: string) => void;
  onCreateVisualNotes: (sourceContent: string) => void;
  onCopied?: () => void;
}

function formatMessageTime(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const ChatMessageRow = memo(function ChatMessageRow({
  message,
  isLastAssistant,
  isStreaming = false,
  localImagePreviewUrl,
  onRegenerate,
  onEditUserMessage,
  onPreviewImage,
  onCreateVisualNotes,
  onCopied,
}: ChatMessageRowProps) {
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoadingVoice, setIsLoadingVoice] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState(message.content);

  useEffect(() => {
    return () => {
      if (isSpeaking) ConanVoice.stopSpeaking();
    };
  }, [isSpeaking]);

  useEffect(() => {
    if (!isEditing) setDraftText(message.content);
  }, [message.content, isEditing]);

  const handleToggleSpeak = () => {
    if (isSpeaking || isLoadingVoice) {
      ConanVoice.stopSpeaking();
      setIsLoadingVoice(false);
      setIsSpeaking(false);
      return;
    }
    const lang = message.intelligence?.language === 'hindi' ? 'hi-IN' : 'en-IN';
    const started = ConanVoice.speak(
      message.content,
      lang,
      () => {
        setIsLoadingVoice(false);
        setIsSpeaking(false);
      },
      (loading) => setIsLoadingVoice(loading),
    );
    setIsSpeaking(started);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      onCopied?.();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked cleanly ignored
    }
  };

  const handleCommitEdit = () => {
    const clean = draftText.trim();
    if (!clean || isStreaming) return;
    setIsEditing(false);
    if (clean === message.content.trim()) return;
    onEditUserMessage?.(message, clean);
  };

  const handleEditKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      setDraftText(message.content);
      setIsEditing(false);
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleCommitEdit();
    }
  };

  const timestamp = formatMessageTime(message.createdAtIso);
  const verifiedSources = ConanResearch.sanitizeSources(message.sources);
  const intelParts: string[] = [];
  if (message.intelligence) {
    if (message.intelligence.capabilitiesUsed.includes('reason')) intelParts.push('Reason');
    if (message.intelligence.capabilitiesUsed.includes('vision')) intelParts.push('Vision');
    if (message.intelligence.memoryUsedCount > 0) {
      intelParts.push(`Memory (${message.intelligence.memoryUsedCount})`);
    }
    if (verifiedSources.length > 0) {
      intelParts.push(
        `Research (${verifiedSources.length} ${verifiedSources.length === 1 ? 'source' : 'sources'})`,
      );
    } else if (message.intelligence.researchFallback) {
      intelParts.push('Web search unavailable — answered from knowledge');
    }
  }

  if (message.role === 'user') {
    return (
      <div className="conan-fade-up group flex flex-col items-end">
        <div className="w-full max-w-[90%] sm:max-w-[78%]">
          {isEditing ? (
            <div className="rounded-2xl border border-blue-500/50 bg-white p-3 shadow-sm dark:bg-[#141821]">
              <textarea
                autoFocus
                rows={3}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                onKeyDown={handleEditKeyDown}
                aria-label="Edit your message"
                className="conan-bare-input w-full resize-y bg-transparent text-[15px] leading-relaxed text-slate-900 caret-[#10b981] placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
              />
              <div className="mt-2.5 flex items-center justify-end gap-2 border-t border-slate-900/8 pt-2.5 dark:border-white/8">
                <button
                  type="button"
                  onClick={() => {
                    setDraftText(message.content);
                    setIsEditing(false);
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-900/12 px-3 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-white/12 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
                <button
                  type="button"
                  disabled={!draftText.trim() || isStreaming}
                  onClick={handleCommitEdit}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-40"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save &amp; resend</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="ml-auto w-fit max-w-full rounded-2xl border border-slate-900/10 bg-[#eceff4] px-4 py-3 text-[15px] leading-7 text-slate-900 dark:border-white/10 dark:bg-[#191d26] dark:text-slate-100">
              {localImagePreviewUrl && (
                <button
                  type="button"
                  onClick={() =>
                    onPreviewImage(
                      localImagePreviewUrl,
                      message.attachmentName || 'Uploaded photo',
                    )
                  }
                  className="group/img relative mb-2.5 block overflow-hidden rounded-xl border border-slate-900/10 bg-black/10 text-left focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-white/12 dark:bg-black/40"
                  aria-label={`View full photo ${message.attachmentName || ''}`}
                >
                  <img
                    src={localImagePreviewUrl}
                    alt={message.attachmentName || 'Uploaded study photo'}
                    loading="lazy"
                    decoding="async"
                    className="max-h-56 w-auto max-w-full rounded-xl object-contain transition-transform duration-200 group-hover/img:scale-[1.02]"
                  />
                  <span className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2 py-1 text-xs font-medium text-white">
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Zoom
                  </span>
                </button>
              )}
              {message.attachmentName && !localImagePreviewUrl && (
                <div className="mb-2 inline-flex max-w-full items-center gap-1.5 text-xs text-blue-700 dark:text-blue-300">
                  <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate font-medium">{message.attachmentName}</span>
                </div>
              )}
              <p className="whitespace-pre-wrap break-words">{message.content}</p>
            </div>
          )}

          {!isEditing && (
            <div className="mt-1.5 flex items-center justify-end gap-2.5 px-1 text-[11px] text-slate-400 dark:text-slate-500">
              {timestamp && <span className="font-mono-tabular">{timestamp}</span>}
              {onEditUserMessage && !isStreaming && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftText(message.content);
                    setIsEditing(true);
                  }}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-500 opacity-100 transition-colors hover:bg-slate-900/6 hover:text-slate-900 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 dark:text-slate-400 dark:hover:bg-white/8 dark:hover:text-white"
                  aria-label="Edit message"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  <span>Edit</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="conan-fade-up flex w-full max-w-full min-w-0 items-start gap-2.5 sm:gap-3.5">
      <ConanLogoMark className="mt-0.5 h-7 w-7 shrink-0 sm:h-8 sm:w-8" />
      <div className="min-w-0 flex-1 text-[15px]">
        <ConanMarkdownRenderer content={message.content} />

        {verifiedSources.length > 0 && (
          <div className="mt-3.5 rounded-xl border border-blue-600/15 bg-blue-50/60 p-3 dark:border-blue-400/20 dark:bg-blue-500/[0.06]">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-blue-700 dark:text-blue-300">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sources</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {verifiedSources.map((src) => (
                <a
                  key={src.url}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-900/10 bg-white px-2.5 py-1.5 text-xs text-slate-700 transition-colors hover:border-blue-500/50 hover:text-slate-950 dark:border-white/10 dark:bg-black/35 dark:text-slate-200 dark:hover:border-blue-400/45 dark:hover:text-white"
                >
                  <span className="max-w-[210px] truncate">{src.title}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        )}

        {(intelParts.length > 0 || timestamp) && (
          <p className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="font-mono-tabular">{timestamp}</span>
            {timestamp && intelParts.length > 0 ? ' · ' : ''}
            {intelParts.join(' · ')}
          </p>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-900/10 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-900/20 hover:text-slate-950 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:border-white/22 dark:hover:text-white"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>

          {ConanVoice.canSpeak() && (
            <button
              type="button"
              onClick={handleToggleSpeak}
              aria-label={isSpeaking ? 'Stop reading aloud' : 'Listen with human voice'}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                isSpeaking
                  ? 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:border-blue-400/40 dark:bg-blue-500/12 dark:text-blue-200'
                  : 'border-slate-900/10 bg-white text-slate-700 hover:border-blue-500/40 hover:text-slate-950 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:border-blue-400/40 dark:hover:text-white'
              }`}
            >
              {isLoadingVoice ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500 dark:text-blue-400" aria-hidden="true" />
                  <span>Loading voice…</span>
                </>
              ) : isSpeaking ? (
                <>
                  <Square className="h-3 w-3 fill-current text-rose-500" aria-hidden="true" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Listen</span>
                </>
              )}
            </button>
          )}

          {isLastAssistant && (
            <button
              type="button"
              onClick={() => onRegenerate(message)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-900/10 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-500/40 hover:text-slate-950 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:border-blue-400/40 dark:hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Regenerate</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onCreateVisualNotes(message.content)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-900/10 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-amber-500/45 hover:text-amber-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:border-amber-400/40 dark:hover:text-amber-200"
          >
            <Crown className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" aria-hidden="true" />
            <span>Notes Image</span>
          </button>
        </div>
      </div>
    </div>
  );
});
