import { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  Camera,
  Check,
  Copy,
  FileText,
  History,
  Image as ImageIcon,
  Monitor,
  Pencil,
  Plus,
  Presentation,
  RotateCcw,
  Search,
  Send,
  Square,
  Trash2,
  X,
  Youtube,
} from 'lucide-react';
import {
  loadPdfFromFile,
  renderPdfPageToCanvas,
} from '../../lib/pdfDocumentEngine';
import type {
  NeuroAttachmentPreview,
  NeuroBoardPayload,
  NeuroChatThread,
  NeuroMemoryItem,
  NeuroMessage,
  NeuroPreferences,
} from '../../lib/neuro/types';
import { sendNeuroChatStream, sendNeuroMultimodalDoubt } from '../../lib/neuro/neuroApi';
import { classifyMediaError } from '../../lib/multimodal/PermissionManager';

interface NeuroChatViewProps {
  threads: NeuroChatThread[];
  activeThread: NeuroChatThread | null;
  prefs: NeuroPreferences;
  memories: NeuroMemoryItem[];
  isGuest: boolean;
  showSplitBoard: boolean;
  initialAction?: 'photo' | 'pdf' | 'youtube' | null;
  onConsumeInitialAction?: () => void;
  onToggleSplitBoard: () => void;
  onSelectThread: (threadId: string) => void;
  onNewThread: () => void;
  onRenameThread: (threadId: string, title: string) => void;
  onDeleteThread: (threadId: string) => void;
  onMessagesChange: (messages: NeuroMessage[], titleHint?: string) => void;
  onBoardUpdate: (board: NeuroBoardPayload) => void;
  onOpenBoardMobile: () => void;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.readAsDataURL(file);
  });
}

async function compressImageDataUrl(dataUrl: string, maxDim = 1400): Promise<{
  dataUrl: string;
  base64Data: string;
  mimeType: 'image/jpeg';
}> {
  const img = new Image();
  img.src = dataUrl;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not load selected image.'));
  });
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(40, Math.round((img.naturalWidth || 800) * scale));
  const h = Math.max(40, Math.round((img.naturalHeight || 600) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable to optimize image.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const outUrl = canvas.toDataURL('image/jpeg', 0.86);
  const comma = outUrl.indexOf(',');
  return {
    dataUrl: outUrl,
    base64Data: comma >= 0 ? outUrl.slice(comma + 1) : '',
    mimeType: 'image/jpeg',
  };
}

export function NeuroChatView({
  threads,
  activeThread,
  prefs,
  memories,
  isGuest,
  showSplitBoard,
  initialAction,
  onConsumeInitialAction,
  onToggleSplitBoard,
  onSelectThread,
  onNewThread,
  onRenameThread,
  onDeleteThread,
  onMessagesChange,
  onBoardUpdate,
  onOpenBoardMobile,
}: NeuroChatViewProps) {
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [attachment, setAttachment] = useState<NeuroAttachmentPreview | null>(null);
  const [uploadStatus, setUploadStatus] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [youtubeOpen, setYoutubeOpen] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [screenNotice, setScreenNotice] = useState('');
  const [canShareScreen, setCanShareScreen] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const messages = activeThread?.messages || [];

  useEffect(() => {
    setCanShareScreen(
      typeof window !== 'undefined' &&
        Boolean(window.isSecureContext) &&
        typeof navigator !== 'undefined' &&
        Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function'),
    );
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, streaming]);

  useEffect(() => {
    if (!initialAction) return;
    if (initialAction === 'photo') {
      fileInputRef.current?.click();
    } else if (initialAction === 'pdf') {
      pdfInputRef.current?.click();
    } else if (initialAction === 'youtube') {
      setYoutubeOpen(true);
    }
    onConsumeInitialAction?.();
  }, [initialAction, onConsumeInitialAction]);

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.messages.some((m) => m.content.toLowerCase().includes(q)),
    );
  }, [searchQuery, threads]);

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const handlePickImage = async (file: File) => {
    setUploadStatus('Optimizing photo…');
    try {
      const rawUrl = await fileToDataUrl(file);
      const optimized = await compressImageDataUrl(rawUrl, 1400);
      setAttachment({
        kind: 'image',
        name: file.name || 'photo-doubt.jpg',
        mimeType: optimized.mimeType,
        dataUrl: optimized.dataUrl,
        base64Data: optimized.base64Data,
      });
      setUploadStatus('');
    } catch (err) {
      setUploadStatus(err instanceof Error ? err.message : 'Unable to read image.');
    }
  };

  const handlePickPdf = async (file: File) => {
    setUploadStatus('Reading PDF page 1 locally…');
    try {
      const pdfDoc = await loadPdfFromFile(file);
      const canvas = document.createElement('canvas');
      const rendered = await renderPdfPageToCanvas(pdfDoc, 1, canvas, 1.4);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      const comma = dataUrl.indexOf(',');
      setAttachment({
        kind: 'pdf',
        name: file.name,
        mimeType: 'image/jpeg',
        dataUrl,
        base64Data: comma >= 0 ? dataUrl.slice(comma + 1) : '',
        extractedText: rendered.fullPageText,
        pageNumber: 1,
        totalPages: pdfDoc.numPages,
      });
      setUploadStatus('');
    } catch (err) {
      setUploadStatus(err instanceof Error ? err.message : 'Unable to open PDF.');
    }
  };

  const handleCaptureScreen = async () => {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setScreenNotice('Screen sharing requires a secure connection (HTTPS or localhost).');
      return;
    }
    if (!canShareScreen) {
      setScreenNotice('Screen sharing is only available on supported desktop browsers.');
      return;
    }
    setScreenNotice('');
    setUploadStatus('Waiting for screen-share permission…');
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 1, max: 5 } },
        audio: false,
      });
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();

      const canvas = document.createElement('canvas');
      const maxDim = 1400;
      const vw = video.videoWidth || 1280;
      const vh = video.videoHeight || 720;
      const scale = Math.min(1, maxDim / Math.max(vw, vh));
      canvas.width = Math.max(40, Math.round(vw * scale));
      canvas.height = Math.max(40, Math.round(vh * scale));
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      const comma = dataUrl.indexOf(',');
      setAttachment({
        kind: 'screen',
        name: 'shared-screen-frame.jpg',
        mimeType: 'image/jpeg',
        dataUrl,
        base64Data: comma >= 0 ? dataUrl.slice(comma + 1) : '',
      });
      setScreenNotice('Captured 1 screen frame — sharing stopped immediately.');
      setUploadStatus('');
    } catch (err) {
      const classified = classifyMediaError(err, 'screen');
      console.warn('[CONAN NEURO screen capture]', classified.errorName, classified.rawMessage);
      setUploadStatus('');
      setScreenNotice(`${classified.userMessage} ${classified.hint}`);
    } finally {
      // Immediately release the share stream whether capture succeeded or failed
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    }
  };

  const runPrompt = async (promptText: string, attached: NeuroAttachmentPreview | null, baseMessages: NeuroMessage[]) => {
    const cleanPrompt = promptText.trim();
    if (!cleanPrompt && !attached) return;

    const userMsg: NeuroMessage = {
      id: `u_${Date.now().toString(36)}`,
      role: 'user',
      content:
        cleanPrompt ||
        (attached?.kind === 'pdf'
          ? `Explain page 1 of ${attached.name}`
          : attached?.kind === 'screen'
            ? 'Explain this shared screen frame'
            : 'Solve this photo doubt'),
      createdAt: new Date().toISOString(),
      mode: attached?.kind === 'pdf' ? 'pdf' : attached?.kind === 'screen' ? 'screen' : attached ? 'vision' : 'chat',
      attachmentName: attached?.name,
      attachmentPreviewUrl: attached?.dataUrl,
    };

    const assistantId = `a_${Date.now().toString(36)}`;
    const placeholder: NeuroMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      createdAt: new Date().toISOString(),
    };

    const withUser = [...baseMessages, userMsg];
    onMessagesChange([...withUser, placeholder], userMsg.content);
    setInput('');
    setAttachment(null);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const reply = attached
        ? await sendNeuroMultimodalDoubt({
            attachment: attached,
            question: userMsg.content,
            prefs,
            history: baseMessages,
            signal: controller.signal,
          })
        : await sendNeuroChatStream({
            history: baseMessages,
            prompt: userMsg.content,
            prefs,
            memories,
            isGuest,
            voiceMode: false,
            includeBoard: true,
            signal: controller.signal,
            onDelta: (partial) => {
              onMessagesChange(
                withUser.concat({
                  id: assistantId,
                  role: 'assistant',
                  content: partial,
                  createdAt: placeholder.createdAt,
                }),
              );
            },
          });

      onMessagesChange(
        withUser.concat({
          id: assistantId,
          role: 'assistant',
          content: reply.text,
          createdAt: placeholder.createdAt,
          boardPayload: reply.board,
        }),
      );
      if (reply.board) {
        onBoardUpdate(reply.board);
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        onMessagesChange(
          withUser.concat({
            id: assistantId,
            role: 'assistant',
            content: 'Generation stopped.',
            createdAt: placeholder.createdAt,
          }),
        );
      } else {
        onMessagesChange(
          withUser.concat({
            id: assistantId,
            role: 'assistant',
            content:
              err instanceof Error
                ? err.message
                : 'Unable to reach CONAN NEURO right now. Please try again.',
            createdAt: placeholder.createdAt,
            error: true,
          }),
        );
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const handleRegenerate = () => {
    if (streaming || messages.length < 1) return;
    const lastUserIdx = [...messages].reverse().findIndex((m) => m.role === 'user');
    if (lastUserIdx < 0) return;
    const realIdx = messages.length - 1 - lastUserIdx;
    const targetUser = messages[realIdx];
    const prior = messages.slice(0, realIdx);
    void runPrompt(targetUser.content, null, prior);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col">
      {/* Hidden File Inputs */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handlePickImage(f);
          e.target.value = '';
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handlePickImage(f);
          e.target.value = '';
        }}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handlePickPdf(f);
          e.target.value = '';
        }}
      />

      {/* Chat Toolbar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#05070E]/75 px-3 py-2.5 backdrop-blur-md sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B1021] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-white/25"
          >
            <History className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">History</span>
          </button>
          <button
            type="button"
            onClick={onNewThread}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-[#0B1021] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-[#2E7DFF]/50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
          <p className="truncate text-xs text-slate-400">
            {activeThread?.title || 'New Study Session'}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleSplitBoard}
          className={`hidden shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition lg:inline-flex ${
            showSplitBoard
              ? 'border-[#2E7DFF]/60 bg-[#2E7DFF]/18 text-white'
              : 'border-white/10 bg-[#0B1021] text-slate-300 hover:border-white/25'
          }`}
        >
          <Presentation className="h-3.5 w-3.5" />
          <span>{showSplitBoard ? 'Hide Board' : 'Split Board'}</span>
        </button>
      </div>

      {/* History Slide-Over Drawer */}
      {historyOpen && (
        <div className="absolute inset-y-0 left-0 z-30 flex w-72 max-w-[85vw] flex-col border-r border-white/12 bg-[#0B1021] shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-300">
              Saved Chats
            </h3>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Close chat history"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="border-b border-white/10 p-2.5">
            <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#05070E] px-2.5 py-1.5">
              <Search className="h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chats…"
                className="w-full bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto p-2">
            {filteredThreads.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-slate-500">No matching chats.</p>
            ) : (
              filteredThreads.map((t) => (
                <div
                  key={t.id}
                  className={`group flex items-center gap-1 rounded-lg px-2 py-2 text-xs transition ${
                    activeThread?.id === t.id
                      ? 'bg-[#2E7DFF]/18 text-white'
                      : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  {editingId === t.id ? (
                    <input
                      autoFocus
                      type="text"
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onBlur={() => {
                        if (editingTitle.trim()) onRenameThread(t.id, editingTitle.trim());
                        setEditingId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          if (editingTitle.trim()) onRenameThread(t.id, editingTitle.trim());
                          setEditingId(null);
                        }
                      }}
                      className="w-full rounded bg-[#05070E] px-1.5 py-0.5 text-xs text-white focus:outline-none"
                    />
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectThread(t.id);
                          setHistoryOpen(false);
                        }}
                        className="min-w-0 flex-1 truncate text-left"
                      >
                        {t.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(t.id);
                          setEditingTitle(t.title);
                        }}
                        aria-label="Rename chat"
                        className="rounded p-1 text-slate-500 opacity-0 hover:bg-white/10 hover:text-white group-hover:opacity-100"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteThread(t.id)}
                        aria-label="Delete chat"
                        className="rounded p-1 text-slate-500 opacity-0 hover:bg-rose-500/20 hover:text-rose-300 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* YouTube URL Honest Notice Drawer */}
      {youtubeOpen && (
        <div className="border-b border-white/10 bg-[#0B1021] px-4 py-3">
          <div className="mx-auto flex max-w-3xl flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Youtube className="h-4 w-4 text-rose-400" />
                <span>YouTube Video Doubt</span>
              </div>
              <button
                type="button"
                onClick={() => setYoutubeOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="Paste a YouTube lecture link…"
              className="w-full rounded-lg border border-white/12 bg-[#05070E] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#2E7DFF] focus:outline-none"
            />
            <p className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-200">
              Automatic YouTube transcript fetching is not configured on this server yet, so
              CONAN NEURO will not invent a summary from a URL alone. Paste the timestamped
              transcript or upload a screenshot of the video slide for a real explanation.
            </p>
          </div>
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
          {messages.length === 0 ? (
            <div className="rounded-3xl border border-white/10 bg-[#0B1021]/65 p-6 text-center">
              <h2 className="font-display text-lg font-semibold text-[#F5F7FF]">
                Ask in Hinglish, Hindi, or English
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Upload a textbook photo, PDF page, or ask for a flowchart &amp; formula breakdown.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {[
                  "Explain Ohm's law with a flowchart & V-I graph",
                  'Quadratic formula derivations Class 10 hinglish mein',
                  'Human heart blood flow diagram banao',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void runPrompt(prompt, null, [])}
                    className="rounded-xl border border-white/10 bg-[#05070E]/80 px-3 py-2 text-xs text-slate-200 transition hover:border-[#2E7DFF]/50 hover:text-white"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <article
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[85%] ${
                    msg.role === 'user'
                      ? 'bg-[#2E7DFF]/22 text-[#F5F7FF] border border-[#2E7DFF]/35'
                      : msg.error
                        ? 'border border-rose-400/30 bg-rose-500/12 text-rose-100'
                        : 'border border-white/10 bg-[#0B1021]/90 text-slate-100'
                  }`}
                >
                  {msg.attachmentPreviewUrl && (
                    <img
                      src={msg.attachmentPreviewUrl}
                      alt={msg.attachmentName || 'Uploaded doubt'}
                      className="mb-2.5 max-h-48 rounded-xl border border-white/10 object-contain"
                    />
                  )}
                  {msg.attachmentName && !msg.attachmentPreviewUrl && (
                    <p className="mb-1.5 text-[11px] font-medium text-[#60A5FA]">
                      Attached: {msg.attachmentName}
                    </p>
                  )}

                  {msg.role === 'assistant' ? (
                    <div className="space-y-2 [&_code]:rounded [&_code]:bg-black/45 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_li]:ml-4 [&_li]:list-disc [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-[#05070E] [&_pre]:p-3 [&_strong]:text-white">
                      {msg.content ? (
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm, remarkMath]}
                          rehypePlugins={[rehypeKatex]}
                        >
                          {msg.content}
                        </ReactMarkdown>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                          <span className="h-2 w-2 animate-pulse rounded-full bg-[#2E7DFF]" />
                          Thinking…
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  )}
                </div>

                {msg.role === 'assistant' && msg.content && (
                  <div className="mt-1.5 flex items-center gap-2 px-1">
                    <button
                      type="button"
                      onClick={() => void handleCopy(msg.id, msg.content)}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-slate-400 hover:bg-white/5 hover:text-white"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    {msg.boardPayload && (
                      <button
                        type="button"
                        onClick={() => {
                          if (msg.boardPayload) onBoardUpdate(msg.boardPayload);
                          onOpenBoardMobile();
                        }}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-[#60A5FA] hover:bg-[#2E7DFF]/12"
                      >
                        <Presentation className="h-3 w-3" />
                        <span>View on Board</span>
                      </button>
                    )}
                    {messages[messages.length - 1]?.id === msg.id && !streaming && (
                      <button
                        type="button"
                        onClick={handleRegenerate}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-slate-400 hover:bg-white/5 hover:text-white"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Regenerate</span>
                      </button>
                    )}
                  </div>
                )}
              </article>
            ))
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-white/10 bg-[#05070E]/90 px-3 py-3 backdrop-blur-md sm:px-4">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
          {(attachment || uploadStatus || screenNotice) && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {attachment && (
                <div className="inline-flex items-center gap-2 rounded-lg border border-[#2E7DFF]/40 bg-[#2E7DFF]/12 px-2.5 py-1 text-slate-100">
                  <span className="truncate max-w-[180px]">{attachment.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    aria-label="Remove attachment"
                    className="rounded p-0.5 hover:bg-white/10"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
              {uploadStatus && <span className="text-slate-400">{uploadStatus}</span>}
              {screenNotice && <span className="text-[#60A5FA]">{screenNotice}</span>}
            </div>
          )}

          {/* Multimodal Input Row */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-[#0B1021] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-[#2E7DFF]/45 hover:text-white"
            >
              <Camera className="h-3 w-3" />
              <span>Camera</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-[#0B1021] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-[#2E7DFF]/45 hover:text-white"
            >
              <ImageIcon className="h-3 w-3" />
              <span>Photo</span>
            </button>
            <button
              type="button"
              onClick={() => pdfInputRef.current?.click()}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-[#0B1021] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-[#7C3AED]/50 hover:text-white"
            >
              <FileText className="h-3 w-3" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={() => setYoutubeOpen((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-[#0B1021] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-white/25 hover:text-white"
            >
              <Youtube className="h-3 w-3" />
              <span>YouTube</span>
            </button>
            {canShareScreen && (
              <button
                type="button"
                onClick={() => void handleCaptureScreen()}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-[#0B1021] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-[#2E7DFF]/45 hover:text-white"
              >
                <Monitor className="h-3 w-3" />
                <span>Screen</span>
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!streaming) void runPrompt(input, attachment, messages);
            }}
            className="flex items-end gap-2 rounded-2xl border border-white/12 bg-[#0B1021] p-2 focus-within:border-[#2E7DFF]/65"
          >
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (!streaming) void runPrompt(input, attachment, messages);
                }
              }}
              placeholder="Ask a doubt in Hinglish, Hindi, or English…"
              className="max-h-32 min-h-[36px] flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-[#F5F7FF] placeholder:text-slate-500 focus:outline-none"
            />
            {streaming ? (
              <button
                type="button"
                onClick={handleStop}
                aria-label="Stop generating"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500 text-white transition hover:bg-rose-400"
              >
                <Square className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() && !attachment}
                aria-label="Send message"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-[#2E7DFF] to-[#7C3AED] text-white transition hover:brightness-110 disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
