import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';
import {
  ArrowUp,
  FileText,
  ImagePlus,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Paperclip,
  Square,
  X,
} from 'lucide-react';
import {
  useVoiceToText,
  VOICE_LANGUAGE_OPTIONS,
} from '../hooks/useVoiceToText';
import {
  formatFileSize,
  processStudyAttachmentFile,
} from '../lib/imageUploadOptimizer';
import type { ConanAttachment } from '../types/conan';

function joinTranscriptText(existing: string, addition: string): string {
  const cleanAdd = addition.trim();
  if (!cleanAdd) return existing;
  if (!existing) return cleanAdd;
  return /\s$/.test(existing) ? `${existing}${cleanAdd}` : `${existing} ${cleanAdd}`;
}

export interface ChatComposerHandle {
  setTextAndFocus: (text: string) => void;
  restoreDraft: (text: string, att: ConanAttachment | null) => void;
  attachFile: (file: File) => void;
  clear: () => void;
  focus: () => void;
}

interface ChatComposerProps {
  selectedClass: string;
  surfaceClass: string;
  isStreaming: boolean;
  onSend: (text: string, attachment: ConanAttachment | null) => Promise<void> | void;
  onStop: () => void;
  onPreviewImage: (src: string, name: string) => void;
}

export const ChatComposer = memo(
  forwardRef<ChatComposerHandle, ChatComposerProps>(function ChatComposer(
    { selectedClass, surfaceClass, isStreaming, onSend, onStop, onPreviewImage },
    ref,
  ) {
    const [inputText, setInputText] = useState('');
    const [attachment, setAttachment] = useState<ConanAttachment | null>(null);
    const [attachmentError, setAttachmentError] = useState('');
    const [isProcessingFile, setIsProcessingFile] = useState(false);

    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const photoInputRef = useRef<HTMLInputElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const resizeRafRef = useRef<number | null>(null);

    const handleFinalTranscript = useCallback((transcript: string) => {
      setInputText((prev) => joinTranscriptText(prev, transcript));
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
        }
      });
    }, []);

    const {
      isSupported: isVoiceSupported,
      isListening,
      interimTranscript,
      voiceError,
      language: voiceLanguage,
      setLanguage: setVoiceLanguage,
      stopListening,
      abortListening,
      toggleListening,
      clearVoiceError,
    } = useVoiceToText({ onFinalTranscript: handleFinalTranscript });

    const displayedText =
      isListening && interimTranscript
        ? joinTranscriptText(inputText, interimTranscript)
        : inputText;

    const scheduleResize = useCallback(() => {
      if (resizeRafRef.current !== null) {
        cancelAnimationFrame(resizeRafRef.current);
      }
      resizeRafRef.current = requestAnimationFrame(() => {
        resizeRafRef.current = null;
        const el = textareaRef.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, 176)}px`;
      });
    }, []);

    useEffect(() => {
      scheduleResize();
      return () => {
        if (resizeRafRef.current !== null) {
          cancelAnimationFrame(resizeRafRef.current);
        }
      };
    }, [displayedText, scheduleResize]);

    useEffect(() => {
      if (isStreaming && isListening) {
        stopListening();
      }
    }, [isStreaming, isListening, stopListening]);

    const handleAttachFile = useCallback(async (file: File) => {
      setAttachmentError('');
      setIsProcessingFile(true);
      try {
        const processed = await processStudyAttachmentFile(file);
        setAttachment(processed);
        textareaRef.current?.focus();
      } catch (err) {
        setAttachmentError(
          err instanceof Error ? err.message : 'Unable to attach that file. Please try again.',
        );
      } finally {
        setIsProcessingFile(false);
      }
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        setTextAndFocus: (text: string) => {
          if (isListening) abortListening();
          setInputText(text);
          requestAnimationFrame(() => {
            const el = textareaRef.current;
            if (el) {
              el.focus();
              el.setSelectionRange(text.length, text.length);
            }
          });
        },
        restoreDraft: (text: string, att: ConanAttachment | null) => {
          setInputText(text);
          setAttachment(att);
        },
        attachFile: (file: File) => {
          void handleAttachFile(file);
        },
        clear: () => {
          if (isListening) abortListening();
          setInputText('');
          setAttachment(null);
          setAttachmentError('');
          clearVoiceError();
        },
        focus: () => {
          textareaRef.current?.focus();
        },
      }),
      [handleAttachFile, isListening, abortListening, clearVoiceError],
    );

    const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      void handleAttachFile(file);
    };

    const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const pastedFile = item.getAsFile();
          if (pastedFile) {
            e.preventDefault();
            const namedFile =
              pastedFile.name && pastedFile.name !== 'image.png'
                ? pastedFile
                : new File([pastedFile], `screenshot-${Date.now()}.png`, {
                    type: pastedFile.type || 'image/png',
                  });
            void handleAttachFile(namedFile);
            return;
          }
        }
      }
    };

    const handleTextareaChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
      if (isListening) {
        abortListening();
      }
      setInputText(e.target.value);
    };

    const triggerSend = useCallback(() => {
      if (isStreaming || isProcessingFile) return;
      const fullText =
        isListening && interimTranscript
          ? joinTranscriptText(inputText, interimTranscript)
          : inputText;
      const raw = fullText.trim();
      if (!raw && !attachment) return;
      if (isListening) {
        abortListening();
      }
      const currentAtt = attachment;
      setInputText('');
      setAttachment(null);
      setAttachmentError('');
      clearVoiceError();
      void onSend(fullText, currentAtt);
    }, [
      isStreaming,
      isProcessingFile,
      isListening,
      interimTranscript,
      inputText,
      attachment,
      abortListening,
      clearVoiceError,
      onSend,
    ]);

    const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        triggerSend();
      }
    };

    const canSend = (Boolean(displayedText.trim()) || Boolean(attachment)) && !isProcessingFile;
    const activeError = attachmentError || voiceError;

    return (
      <div className="shrink-0 px-3 pt-2 pb-4 sm:px-6 sm:pb-6">
        <div className="mx-auto max-w-3xl">
          {activeError && (
            <div
              role="alert"
              className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
            >
              <span>{activeError}</span>
              <button
                type="button"
                onClick={() => {
                  setAttachmentError('');
                  clearVoiceError();
                }}
                aria-label="Dismiss message"
                className="rounded p-0.5 text-rose-200 hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {isListening && (
            <div
              role="status"
              aria-live="polite"
              className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-100"
            >
              <div className="flex items-center gap-2.5">
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-500" />
                </span>
                <span className="font-medium text-white">
                  Listening… speak your question clearly
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <div
                  className="inline-flex items-center rounded-lg border border-white/12 bg-black/30 p-0.5"
                  role="group"
                  aria-label="Voice recognition language"
                >
                  {VOICE_LANGUAGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => setVoiceLanguage(opt.code)}
                      title={opt.label}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        voiceLanguage === opt.code
                          ? 'bg-rose-500 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={stopListening}
                  className="rounded-lg border border-rose-300/30 bg-rose-500/20 px-2.5 py-1 text-[11px] font-medium text-rose-100 transition-colors hover:bg-rose-500/30 hover:text-white"
                >
                  Stop
                </button>
              </div>
            </div>
          )}

          {isProcessingFile && (
            <div className="mb-2 inline-flex items-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/10 px-3.5 py-2 text-xs text-indigo-100">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-300" aria-hidden="true" />
              <span>Optimizing photo for fast, clear AI reading…</span>
            </div>
          )}

          {attachment && !isProcessingFile && (
            <div className="mb-2.5 inline-flex max-w-full items-center gap-3 rounded-2xl border border-indigo-300/30 bg-indigo-500/10 p-2 pr-3 text-xs text-indigo-100">
              {attachment.kind === 'image' && attachment.previewUrl ? (
                <button
                  type="button"
                  onClick={() => onPreviewImage(attachment.previewUrl!, attachment.name)}
                  className="group relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-black/50 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  aria-label={`Preview ${attachment.name}`}
                >
                  <img
                    src={attachment.previewUrl}
                    alt={attachment.name}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                    <Maximize2 className="h-3.5 w-3.5 text-white" aria-hidden="true" />
                  </span>
                </button>
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/[0.06]">
                  <FileText className="h-5 w-5 text-indigo-300" aria-hidden="true" />
                </div>
              )}

              <div className="min-w-0">
                <p className="max-w-[200px] truncate font-medium text-white sm:max-w-[300px]">
                  {attachment.name}
                </p>
                <p className="mt-0.5 text-[11px] text-indigo-200/80">
                  {attachment.kind === 'image' ? 'Photo ready' : 'Study notes ready'}
                  {attachment.sizeBytes ? ` · ${formatFileSize(attachment.sizeBytes)}` : ''}
                  {attachment.width && attachment.height
                    ? ` · ${attachment.width}×${attachment.height}`
                    : ''}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setAttachment(null)}
                aria-label="Remove attachment"
                className="ml-1 rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          <div
            className={`flex items-end gap-1.5 rounded-3xl border px-2.5 py-2 shadow-[0_8px_28px_rgba(0,0,0,0.38)] transition-colors sm:gap-2 sm:px-3 sm:py-2.5 ${
              isListening
                ? 'border-rose-400/55 ring-1 ring-rose-500/25'
                : 'border-white/14 focus-within:border-indigo-400/55'
            } ${surfaceClass}`}
          >
            {/* Dedicated Photo / Camera picker */}
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileInputChange}
              className="hidden"
            />
            {/* General Study Notes / File picker */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.txt,.md,.csv,.json"
              onChange={handleFileInputChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={isStreaming || isProcessingFile}
              aria-label="Upload photo of question or notes"
              title="Upload photo (camera, gallery, or paste screenshot)"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-indigo-300 transition-colors hover:bg-indigo-500/15 hover:text-indigo-200 disabled:opacity-40"
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isStreaming || isProcessingFile}
              aria-label="Attach study file"
              title="Attach study notes (TXT, MD, CSV, JSON)"
              className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-white/8 hover:text-white disabled:opacity-40 sm:flex"
            >
              <Paperclip className="h-4 w-4" aria-hidden="true" />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={displayedText}
              onChange={handleTextareaChange}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder={
                isListening
                  ? 'Listening… speak your doubt or topic aloud'
                  : attachment?.kind === 'image'
                    ? 'Add a question about this photo (or press Send to solve)...'
                    : 'Ask CONAN AI, tap mic to speak, or upload a photo...'
              }
              aria-label="Ask CONAN AI anything"
              className="max-h-44 flex-1 resize-none bg-transparent py-2 text-sm leading-relaxed text-white placeholder:text-slate-500 focus:outline-none sm:text-[15px]"
            />

            <button
              type="button"
              onClick={toggleListening}
              disabled={isStreaming || isProcessingFile}
              aria-label={isListening ? 'Stop voice-to-text' : 'Start voice-to-text'}
              aria-pressed={isListening}
              title={
                !isVoiceSupported
                  ? 'Voice-to-text is not supported in this browser (try Chrome, Edge, or Safari)'
                  : isListening
                    ? 'Stop voice input'
                    : 'Ask by voice (Web Speech API)'
              }
              className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all disabled:opacity-40 ${
                isListening
                  ? 'bg-rose-500/20 text-rose-300 ring-2 ring-rose-500/60 hover:bg-rose-500/30 hover:text-white'
                  : isVoiceSupported
                    ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                    : 'text-slate-500 opacity-60 hover:bg-white/5 hover:text-slate-300'
              }`}
            >
              {isListening ? (
                <>
                  <span className="pointer-events-none absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-500" />
                  </span>
                  <MicOff className="h-4 w-4" aria-hidden="true" />
                </>
              ) : (
                <Mic className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop generating"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#05060b] transition-colors hover:bg-slate-200"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={triggerSend}
                disabled={!canSend}
                aria-label="Send message"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#05060b] transition-colors hover:bg-indigo-100 disabled:bg-white/15 disabled:text-slate-500"
              >
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <p className="mt-2 text-center text-[11px] text-slate-500">
            CONAN AI explains concepts for {selectedClass}. Tip: Tap the mic to ask by voice, or upload, drag &amp; drop, or paste textbook photos.
          </p>
        </div>
      </div>
    );
  }),
);
