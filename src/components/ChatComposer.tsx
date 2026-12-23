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
  Paperclip,
  Square,
  X,
} from 'lucide-react';
import { useVoiceToText } from '../hooks/useVoiceToText';
import { refineVoiceTranscript } from '../lib/conanChatClient';
import { DocumentUnderstandingEngine } from '../lib/engines/DocumentUnderstandingEngine';
import { formatFileSize } from '../lib/imageUploadOptimizer';
import type { ConanAttachment } from '../types/conan';
import { ConanVoiceBubble } from './ConanVoiceBubble';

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
  board?: string;
  surfaceClass: string;
  isStreaming: boolean;
  isGuest?: boolean;
  onSend: (text: string, attachment: ConanAttachment | null) => Promise<void> | void;
  onStop: () => void;
  onPreviewImage: (src: string, name: string) => void;
}

export const ChatComposer = memo(
  forwardRef<ChatComposerHandle, ChatComposerProps>(function ChatComposer(
    {
      selectedClass,
      board = 'CBSE',
      surfaceClass,
      isStreaming,
      isGuest = false,
      onSend,
      onStop,
      onPreviewImage,
    },
    ref,
  ) {
    const [inputText, setInputText] = useState('');
    const [attachment, setAttachment] = useState<ConanAttachment | null>(null);
    const [attachmentError, setAttachmentError] = useState('');
    const [isProcessingFile, setIsProcessingFile] = useState(false);
    const [isAnalyzingVoice, setIsAnalyzingVoice] = useState(false);

    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const photoInputRef = useRef<HTMLInputElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const resizeRafRef = useRef<number | null>(null);

    const {
      isSupported: isVoiceSupported,
      isListening,
      hasDetectedSpeech,
      elapsedSeconds,
      voiceError,
      language: voiceLanguage,
      setLanguage: setVoiceLanguage,
      startListening,
      finishAndGetTranscript,
      cancelListening,
      clearVoiceError,
      sampleAudioFrame,
    } = useVoiceToText();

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
    }, [inputText, scheduleResize]);

    useEffect(() => {
      if (isStreaming && isListening) {
        cancelListening();
      }
    }, [isStreaming, isListening, cancelListening]);

    const handleAttachFile = useCallback(
      async (file: File) => {
        if (isGuest) {
          setAttachmentError(
            'Uploading textbook photos and study files is disabled in Guest Mode. Sign in free to unlock.',
          );
          return;
        }
        setAttachmentError('');
        setIsProcessingFile(true);
        try {
          const processed = await DocumentUnderstandingEngine.processAttachment(file);
          setAttachment(processed);
          textareaRef.current?.focus();
        } catch (err) {
          setAttachmentError(
            err instanceof Error ? err.message : 'Unable to attach that file. Please try again.',
          );
        } finally {
          setIsProcessingFile(false);
        }
      },
      [isGuest],
    );

    useImperativeHandle(
      ref,
      () => ({
        setTextAndFocus: (text: string) => {
          if (isListening) cancelListening();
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
          if (isListening) cancelListening();
          setInputText('');
          setAttachment(null);
          setAttachmentError('');
          clearVoiceError();
        },
        focus: () => {
          textareaRef.current?.focus();
        },
      }),
      [handleAttachFile, isListening, cancelListening, clearVoiceError],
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

    const handleOpenVoiceBubble = useCallback(() => {
      if (isStreaming || isProcessingFile || isAnalyzingVoice) return;
      setAttachmentError('');
      clearVoiceError();
      startListening();
    }, [isStreaming, isProcessingFile, isAnalyzingVoice, clearVoiceError, startListening]);

    const handleStopAndAskVoice = useCallback(async () => {
      if (isAnalyzingVoice) return;
      const rawSpoken = await finishAndGetTranscript();

      if (!rawSpoken.trim()) {
        setAttachmentError(
          'No speech was detected. Tap the mic, speak your question, then tap Stop & Ask.',
        );
        return;
      }

      if (isGuest) {
        const combinedMessage = joinTranscriptText(inputText.trim(), rawSpoken.trim());
        setInputText('');
        setAttachment(null);
        setAttachmentError('');
        clearVoiceError();
        if (combinedMessage) {
          void onSend(combinedMessage, null);
        }
        return;
      }

      setIsAnalyzingVoice(true);
      try {
        const { refinedText } = await refineVoiceTranscript({
          transcript: rawSpoken,
          selectedClass,
          board,
          language: voiceLanguage,
        });

        const polished = refinedText.trim() || rawSpoken.trim();
        const combinedMessage = joinTranscriptText(inputText.trim(), polished);
        const currentAtt = attachment;

        setInputText('');
        setAttachment(null);
        setAttachmentError('');
        clearVoiceError();
        setIsAnalyzingVoice(false);

        if (combinedMessage || currentAtt) {
          void onSend(combinedMessage, currentAtt);
        }
      } catch {
        const combinedMessage = joinTranscriptText(inputText.trim(), rawSpoken.trim());
        const currentAtt = attachment;
        setInputText('');
        setAttachment(null);
        setIsAnalyzingVoice(false);
        if (combinedMessage || currentAtt) {
          void onSend(combinedMessage, currentAtt);
        }
      }
    }, [
      isGuest,
      isAnalyzingVoice,
      finishAndGetTranscript,
      selectedClass,
      board,
      voiceLanguage,
      inputText,
      attachment,
      clearVoiceError,
      onSend,
    ]);

    const triggerSend = useCallback(() => {
      if (isStreaming || isProcessingFile || isAnalyzingVoice) return;
      const raw = inputText.trim();
      if (!raw && !attachment) return;
      const currentText = inputText;
      const currentAtt = attachment;
      setInputText('');
      setAttachment(null);
      setAttachmentError('');
      clearVoiceError();
      void onSend(currentText, currentAtt);
    }, [isStreaming, isProcessingFile, isAnalyzingVoice, inputText, attachment, clearVoiceError, onSend]);

    const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        triggerSend();
      }
    };

    const canSend =
      (Boolean(inputText.trim()) || Boolean(attachment)) &&
      !isProcessingFile &&
      !isAnalyzingVoice;
    const activeError = attachmentError || voiceError;
    const showVoiceBubble = isListening || isAnalyzingVoice;

    return (
      <div className="shrink-0 px-3 pt-2 pb-4 sm:px-6 sm:pb-6">
        {showVoiceBubble && (
          <ConanVoiceBubble
            phase={isAnalyzingVoice ? 'analyzing' : 'listening'}
            elapsedSeconds={elapsedSeconds}
            hasDetectedSpeech={hasDetectedSpeech}
            language={voiceLanguage}
            onChangeLanguage={setVoiceLanguage}
            onStopAndAsk={() => void handleStopAndAskVoice()}
            onCancel={cancelListening}
            sampleAudioFrame={sampleAudioFrame}
          />
        )}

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

          {isProcessingFile && (
            <div className="mb-2 inline-flex items-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/10 px-3.5 py-2 text-xs text-indigo-100">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-300" aria-hidden="true" />
              <span>Reading & optimizing your file for fast AI analysis…</span>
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
                    loading="lazy"
                    decoding="async"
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
                  {attachment.kind === 'image'
                    ? 'Photo ready'
                    : attachment.mimeType === 'application/pdf'
                      ? 'PDF text extracted & ready'
                      : 'Study notes ready'}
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
            className={`rounded-3xl border border-white/15 px-3.5 pt-3 pb-2.5 shadow-[0_10px_32px_rgba(0,0,0,0.4)] transition-colors focus-within:border-indigo-400/60 sm:px-4 ${surfaceClass}`}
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
              accept="image/*,.pdf,.txt,.md,.csv,.json"
              onChange={handleFileInputChange}
              className="hidden"
            />

            <textarea
              ref={textareaRef}
              rows={1}
              maxLength={isGuest ? 1500 : undefined}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder={
                attachment?.kind === 'image'
                  ? 'Ask about this photo, or tap Send to solve...'
                  : attachment?.mimeType === 'application/pdf'
                    ? 'Ask to summarize, explain, or quiz from this PDF...'
                    : 'Ask anything...'
              }
              aria-label="Ask CONAN AI anything"
              className="max-h-44 min-h-[40px] w-full resize-none bg-transparent px-1 py-1 text-base leading-relaxed text-white placeholder:text-slate-400 focus:outline-none sm:text-[15px]"
            />

            <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/8 pt-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (isGuest) {
                      setAttachmentError(
                        'Photo uploads need a free account. Sign in free to upload photos.',
                      );
                      return;
                    }
                    photoInputRef.current?.click();
                  }}
                  disabled={isStreaming || isProcessingFile || showVoiceBubble}
                  aria-label="Add photo"
                  title={isGuest ? 'Sign in free to add photos' : 'Add a photo from camera or gallery'}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 sm:text-[13px] ${
                    isGuest
                      ? 'text-slate-500 hover:bg-white/5 hover:text-slate-300'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <ImagePlus className="h-4 w-4 text-indigo-300" aria-hidden="true" />
                  <span>Photo</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (isGuest) {
                      setAttachmentError(
                        'File uploads need a free account. Sign in free to attach files.',
                      );
                      return;
                    }
                    fileInputRef.current?.click();
                  }}
                  disabled={isStreaming || isProcessingFile || showVoiceBubble}
                  aria-label="Add PDF or file"
                  title={isGuest ? 'Sign in free to attach PDFs or files' : 'Attach PDF or notes file (PDF, TXT, MD, CSV, JSON)'}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 sm:px-3 sm:text-[13px] ${
                    isGuest
                      ? 'text-slate-500 hover:bg-white/5 hover:text-slate-300'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Paperclip className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  <span>PDF / File</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenVoiceBubble}
                  disabled={isStreaming || isProcessingFile || showVoiceBubble}
                  aria-label="Speak your question"
                  title={
                    !isVoiceSupported
                      ? 'Voice typing works in Chrome, Edge, or Safari'
                      : 'Tap and speak your question out loud'
                  }
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 sm:text-[13px] ${
                    isVoiceSupported
                      ? 'border-white/12 bg-white/[0.04] text-slate-100 hover:border-indigo-400/45 hover:bg-indigo-500/15 hover:text-white'
                      : 'border-white/8 text-slate-500 opacity-60 hover:bg-white/5'
                  }`}
                >
                  <Mic className="h-4 w-4 text-indigo-300" aria-hidden="true" />
                  <span>Speak</span>
                </button>

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={onStop}
                    aria-label="Stop reply"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-semibold text-[#05060b] transition-colors hover:bg-slate-200 sm:text-[13px]"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={triggerSend}
                    disabled={!canSend}
                    aria-label="Send message"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-4 py-1.5 text-xs font-semibold text-[#05060b] transition-colors hover:bg-indigo-100 disabled:bg-white/15 disabled:text-slate-500 sm:text-[13px]"
                  >
                    <span>Send</span>
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <p className="mt-2 text-center text-xs text-slate-400">
            {isGuest
              ? 'Guest Trial: 5 free chats & 3 study images · Sign in free to save your chats.'
              : 'Press Enter to send, or tap Speak to talk naturally.'}
          </p>
        </div>
      </div>
    );
  }),
);
