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
import {
  formatFileSize,
  processStudyAttachmentFile,
} from '../lib/imageUploadOptimizer';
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
            className={`flex items-end gap-1.5 rounded-3xl border border-white/14 px-2.5 py-2 shadow-[0_8px_28px_rgba(0,0,0,0.38)] transition-colors focus-within:border-indigo-400/55 sm:gap-2 sm:px-3 sm:py-2.5 ${surfaceClass}`}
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
              onClick={() => {
                if (isGuest) {
                  setAttachmentError(
                    'Uploading textbook photos is disabled in Guest Mode. Sign in free to unlock.',
                  );
                  return;
                }
                photoInputRef.current?.click();
              }}
              disabled={isStreaming || isProcessingFile || showVoiceBubble}
              aria-label="Upload photo of question or notes"
              title={
                isGuest
                  ? 'Sign in free to upload textbook photos'
                  : 'Upload photo (camera, gallery, or paste screenshot)'
              }
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-40 ${
                isGuest
                  ? 'text-slate-600 hover:bg-white/5 hover:text-slate-400'
                  : 'text-indigo-300 hover:bg-indigo-500/15 hover:text-indigo-200'
              }`}
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (isGuest) {
                  setAttachmentError(
                    'Study file uploads are disabled in Guest Mode. Sign in free to unlock.',
                  );
                  return;
                }
                fileInputRef.current?.click();
              }}
              disabled={isStreaming || isProcessingFile || showVoiceBubble}
              aria-label="Attach study file"
              title={
                isGuest
                  ? 'Sign in free to attach study files'
                  : 'Attach study notes (TXT, MD, CSV, JSON)'
              }
              className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-40 sm:flex ${
                isGuest
                  ? 'text-slate-600 hover:bg-white/5 hover:text-slate-400'
                  : 'text-slate-400 hover:bg-white/8 hover:text-white'
              }`}
            >
              <Paperclip className="h-4 w-4" aria-hidden="true" />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              maxLength={isGuest ? 1500 : undefined}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder={
                isGuest
                  ? 'Try CONAN AI as a guest (limited to 5 turns, no chat history saved)...'
                  : attachment?.kind === 'image'
                    ? 'Add a question about this photo (or press Send to solve)...'
                    : 'Ask CONAN AI, tap mic to speak, or upload a photo...'
              }
              aria-label="Ask CONAN AI anything"
              className="max-h-44 flex-1 resize-none bg-transparent py-2 text-sm leading-relaxed text-white placeholder:text-slate-500 focus:outline-none sm:text-[15px]"
            />

            <button
              type="button"
              onClick={handleOpenVoiceBubble}
              disabled={isStreaming || isProcessingFile || showVoiceBubble}
              aria-label="Open CONAN Voice assistant"
              title={
                !isVoiceSupported
                  ? 'Voice input is not supported in this browser (try Chrome, Edge, or Safari)'
                  : 'Tap to speak — smart voice bubble with automatic wording correction'
              }
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all disabled:opacity-40 ${
                isVoiceSupported
                  ? 'text-indigo-300 hover:bg-indigo-500/15 hover:text-white'
                  : 'text-slate-500 opacity-60 hover:bg-white/5 hover:text-slate-300'
              }`}
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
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
            {isGuest
              ? 'Guest Trial: Limited to 5 chat turns & 3 image generations. Chat history is not saved.'
              : `CONAN AI explains concepts for ${selectedClass}. Tip: Tap the mic to speak naturally, or upload, drag & drop, or paste textbook photos.`}
          </p>
        </div>
      </div>
    );
  }),
);
