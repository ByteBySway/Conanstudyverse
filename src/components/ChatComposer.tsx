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
  isStreaming: boolean;
  isGuest?: boolean;
  hasBottomNavBelow?: boolean;
  onSend: (text: string, attachment: ConanAttachment | null) => Promise<void> | void;
  onStop: () => void;
  onPreviewImage: (src: string, name: string) => void;
}

export const ChatComposer = memo(
  forwardRef<ChatComposerHandle, ChatComposerProps>(function ChatComposer(
    {
      selectedClass,
      board = 'CBSE',
      isStreaming,
      isGuest = false,
      hasBottomNavBelow = false,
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
    const fileInputRef = useRef<HTMLInputElement>(null);
    const resizeRafRef = useRef<number | null>(null);
    const isComposingRef = useRef(false);
    const prevValueLenRef = useRef(0);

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

    const scheduleResize = useCallback((force = false) => {
      if (resizeRafRef.current !== null) {
        cancelAnimationFrame(resizeRafRef.current);
      }
      resizeRafRef.current = requestAnimationFrame(() => {
        resizeRafRef.current = null;
        const el = textareaRef.current;
        if (!el) return;
        const val = el.value;
        const prevLen = prevValueLenRef.current;
        prevValueLenRef.current = val.length;

        if (!val) {
          if (el.style.height !== '44px') el.style.height = '44px';
          return;
        }
        // Skip reflow-heavy height collapse while Gboard/IME is actively composing a word
        if (isComposingRef.current && !force) return;

        const currentHeight = el.clientHeight || 44;
        const needsGrow = el.scrollHeight > currentHeight + 1;
        const needsShrinkCheck = force || val.length < prevLen || val.includes('\n');

        if (!needsGrow && !needsShrinkCheck) {
          return;
        }
        if (needsShrinkCheck && !needsGrow) {
          el.style.height = '44px';
        }
        const nextHeight = `${Math.max(44, Math.min(el.scrollHeight, 144))}px`;
        if (el.style.height !== nextHeight) {
          el.style.height = nextHeight;
        }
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
      if (isComposingRef.current || e.nativeEvent.isComposing || e.keyCode === 229) {
        return;
      }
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
      <div
        className={`w-full shrink-0 border-t border-slate-900/6 bg-[#f6f7f9] px-3 pt-2.5 sm:px-5 dark:border-white/[0.06] dark:bg-[#090a0d] ${
          hasBottomNavBelow ? 'pb-2.5' : 'pb-[max(0.75rem,env(safe-area-inset-bottom))]'
        }`}
      >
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

        <div className="mx-auto w-full max-w-3xl">
          {activeError && (
            <div
              role="alert"
              className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:bg-rose-500/10 dark:text-rose-200"
            >
              <span className="min-w-0 break-words">{activeError}</span>
              <button
                type="button"
                onClick={() => {
                  setAttachmentError('');
                  clearVoiceError();
                }}
                aria-label="Dismiss message"
                className="shrink-0 rounded p-0.5 text-rose-700 hover:bg-rose-500/15 dark:text-rose-200 dark:hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {isProcessingFile && (
            <div className="mb-2 inline-flex items-center gap-2 rounded-xl border border-blue-500/25 bg-blue-50 px-3 py-1.5 text-xs text-blue-900 dark:bg-blue-500/10 dark:text-blue-100">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Preparing file…</span>
            </div>
          )}

          {attachment && !isProcessingFile && (
            <div className="mb-2 inline-flex max-w-full items-center gap-2.5 rounded-xl border border-slate-900/12 bg-white p-1.5 pr-2.5 text-xs text-slate-800 dark:border-white/12 dark:bg-[#14171f] dark:text-slate-100">
              {attachment.kind === 'image' && attachment.previewUrl ? (
                <button
                  type="button"
                  onClick={() => onPreviewImage(attachment.previewUrl!, attachment.name)}
                  className="group relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-900/10 bg-black/10 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-white/15 dark:bg-black/50"
                  aria-label={`Preview ${attachment.name}`}
                >
                  <img
                    src={attachment.previewUrl}
                    alt={attachment.name}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                    <Maximize2 className="h-3 w-3 text-white" aria-hidden="true" />
                  </span>
                </button>
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-900/10 bg-slate-100 dark:border-white/12 dark:bg-white/[0.06]">
                  <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                </div>
              )}

              <div className="min-w-0">
                <p className="max-w-[180px] truncate font-medium text-slate-900 sm:max-w-[280px] dark:text-white">
                  {attachment.name}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {attachment.kind === 'image'
                    ? 'Photo'
                    : attachment.mimeType === 'application/pdf'
                      ? 'PDF'
                      : 'Document'}
                  {attachment.sizeBytes ? ` · ${formatFileSize(attachment.sizeBytes)}` : ''}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setAttachment(null)}
                aria-label="Remove attachment"
                className="shrink-0 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-900/6 hover:text-slate-900 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Single-row minimal composer with Attach, Voice & Send inside */}
          <div className="flex items-end gap-1.5 rounded-2xl border border-slate-900/14 bg-white p-1.5 transition-colors focus-within:border-blue-500/60 dark:border-white/12 dark:bg-[#12151c] dark:focus-within:border-blue-400/55">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf,.txt,.md,.csv,.json"
              onChange={handleFileInputChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => {
                if (isGuest) {
                  setAttachmentError(
                    'File and photo uploads need a free account. Sign in free to attach files.',
                  );
                  return;
                }
                fileInputRef.current?.click();
              }}
              disabled={isStreaming || isProcessingFile || showVoiceBubble}
              aria-label="Attach photo, PDF, or file"
              title={isGuest ? 'Sign in free to attach files' : 'Attach photo, PDF, or notes'}
              className="conan-press flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-900/6 hover:text-slate-950 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-white/8 dark:hover:text-white"
            >
              <Paperclip className="h-[19px] w-[19px]" aria-hidden="true" />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              maxLength={isGuest ? 1500 : undefined}
              enterKeyHint="send"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              autoCapitalize="none"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onCompositionStart={() => {
                isComposingRef.current = true;
              }}
              onCompositionEnd={() => {
                isComposingRef.current = false;
                scheduleResize(true);
              }}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              onFocus={() => {
                window.dispatchEvent(new CustomEvent('conan:composer-focus'));
              }}
              placeholder={
                attachment?.kind === 'image'
                  ? 'Ask about this image…'
                  : attachment?.mimeType === 'application/pdf'
                    ? 'Ask about this PDF…'
                    : 'Message CONAN…'
              }
              aria-label="Message CONAN AI"
              className="conan-bare-input max-h-36 min-h-[44px] min-w-0 flex-1 resize-none appearance-none overflow-y-auto bg-transparent py-2.5 px-1 text-base leading-6 text-slate-900 caret-[#10b981] placeholder:text-slate-400 focus:outline-none sm:text-[15px] dark:text-white dark:placeholder:text-slate-500"
            />

            <button
              type="button"
              onClick={handleOpenVoiceBubble}
              disabled={isStreaming || isProcessingFile || showVoiceBubble}
              aria-label="Voice input"
              title={
                !isVoiceSupported
                  ? 'Voice typing works in Chrome, Edge, or Safari'
                  : 'Speak your question'
              }
              className="conan-press flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-900/6 hover:text-slate-950 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-white/8 dark:hover:text-white"
            >
              <Mic className="h-[19px] w-[19px]" aria-hidden="true" />
            </button>

            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop response"
                className="conan-press flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={triggerSend}
                disabled={!canSend}
                aria-label="Send message"
                className="conan-press flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white transition-colors hover:bg-blue-500 disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-white/10 dark:disabled:text-slate-500"
              >
                <ArrowUp className="h-[19px] w-[19px]" aria-hidden="true" />
              </button>
            )}
          </div>

          <p className="mt-1.5 hidden text-center text-[11px] text-slate-500 sm:block dark:text-slate-500">
            {isGuest
              ? 'Guest Trial: 5 free chats & 3 study images · Sign in free to save your chats.'
              : 'Enter to send · Shift + Enter for new line'}
          </p>
        </div>
      </div>
    );
  }),
);
