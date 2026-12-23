import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ChevronLeft,
  ChevronRight,
  Crop,
  FileText,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  cropSelectionToJpeg,
  extractRegionAndContextText,
  loadPdfFromFile,
  renderPdfPageToCanvas,
  type NormalizedRect,
  type PdfTextBox,
} from '../../lib/pdfDocumentEngine';

export interface DocumentSelectionPayload {
  fileName: string;
  pageNumber?: number;
  selectedText: string;
  surroundingContext?: string;
  imageBase64?: string;
  imageMimeType?: 'image/jpeg';
  imageDataUrl?: string;
}

interface SmartDocumentPanelProps {
  onExplainSelection: (payload: DocumentSelectionPayload) => void;
  onClose?: () => void;
}

export function SmartDocumentPanel({
  onExplainSelection,
  onClose,
}: SmartDocumentPanelProps) {
  const [docKind, setDocKind] = useState<'none' | 'pdf' | 'image' | 'text'>('none');
  const [fileName, setFileName] = useState('');
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [textBoxes, setTextBoxes] = useState<PdfTextBox[]>([]);
  const [fullPageText, setFullPageText] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Drag-to-select normalized rectangle
  const [selection, setSelection] = useState<NormalizedRect | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Render active PDF page when pageNumber or pdfDoc changes
  useEffect(() => {
    if (docKind !== 'pdf' || !pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    setLoading(true);
    setSelection(null);

    void renderPdfPageToCanvas(pdfDoc, pageNumber, canvasRef.current, 1.25)
      .then((res) => {
        if (cancelled) return;
        setTextBoxes(res.textBoxes);
        setFullPageText(res.fullPageText);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : 'Failed to render PDF page.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [docKind, pageNumber, pdfDoc]);

  const handleFile = useCallback(async (file: File) => {
    setErrorMsg(null);
    setSelection(null);
    setFileName(file.name);

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      setLoading(true);
      try {
        const doc = await loadPdfFromFile(file);
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setPageNumber(1);
        setImageUrl(null);
        setTextContent('');
        setDocKind('pdf');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not open PDF.');
        setLoading(false);
      }
      return;
    }

    if (file.type.startsWith('image/')) {
      if (file.size > 15 * 1024 * 1024) {
        setErrorMsg('Image is larger than 15 MB. Please upload a smaller image.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setImageUrl(typeof reader.result === 'string' ? reader.result : null);
        setPdfDoc(null);
        setTextContent('');
        setDocKind('image');
      };
      reader.readAsDataURL(file);
      return;
    }

    if (
      file.type.startsWith('text/') ||
      /\.(txt|md|csv)$/i.test(file.name)
    ) {
      const content = await file.text();
      setTextContent(content.slice(0, 40000));
      setPdfDoc(null);
      setImageUrl(null);
      setDocKind('text');
      return;
    }

    setErrorMsg('Please upload a PDF, image/screenshot, or text (.txt / .md) document.');
  }, []);

  const toNormalized = (clientX: number, clientY: number) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNormalized(e.clientX, e.clientY);
    dragStartRef.current = pt;
    setSelection({ x: pt.x, y: pt.y, w: 0, h: 0 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const pt = toNormalized(e.clientX, e.clientY);
    const s = dragStartRef.current;
    setSelection({
      x: Math.min(s.x, pt.x),
      y: Math.min(s.y, pt.y),
      w: Math.abs(pt.x - s.x),
      h: Math.abs(pt.y - s.y),
    });
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
    setSelection((prev) => (prev && prev.w > 0.03 && prev.h > 0.03 ? prev : null));
  };

  const handleExplainRegion = useCallback(() => {
    if (docKind === 'pdf' && canvasRef.current) {
      const region = selection;
      const { extractedText, surroundingContext } = region
        ? extractRegionAndContextText(textBoxes, region)
        : { extractedText: fullPageText, surroundingContext: '' };
      try {
        const crop = cropSelectionToJpeg(canvasRef.current, region);
        onExplainSelection({
          fileName,
          pageNumber,
          selectedText: extractedText || fullPageText.slice(0, 2000),
          surroundingContext,
          imageBase64: crop.base64Data,
          imageMimeType: crop.mimeType,
          imageDataUrl: crop.imageDataUrl,
        });
      } catch {
        onExplainSelection({
          fileName,
          pageNumber,
          selectedText: extractedText || fullPageText.slice(0, 2000),
          surroundingContext,
        });
      }
      return;
    }

    if (docKind === 'image' && imgRef.current) {
      try {
        const crop = cropSelectionToJpeg(imgRef.current, selection);
        onExplainSelection({
          fileName,
          selectedText: selection ? 'Explain the cropped region from this image.' : 'Explain this uploaded image.',
          imageBase64: crop.base64Data,
          imageMimeType: crop.mimeType,
          imageDataUrl: crop.imageDataUrl,
        });
      } catch {
        setErrorMsg('Image is still loading. Try again in a moment.');
      }
      return;
    }

    if (docKind === 'text') {
      const picked = window.getSelection()?.toString().trim();
      onExplainSelection({
        fileName,
        selectedText: picked || textContent.slice(0, 2600),
      });
    }
  }, [docKind, fileName, fullPageText, onExplainSelection, pageNumber, selection, textBoxes, textContent]);

  return (
    <div className="flex h-full flex-col bg-zinc-50 dark:bg-zinc-950">
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,image/*,.txt,.md"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleFile(f);
        }}
      />

      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {fileName || 'Document Understanding'}
          </h2>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {docKind === 'pdf'
              ? `Page ${pageNumber} of ${numPages} · Drag on page to select a section`
              : docKind === 'image'
                ? 'Drag across the image to ask about a specific question'
                : docKind === 'text'
                  ? 'Highlight any paragraph or click Explain Full Section'
                  : 'Upload PDF, image, screenshot, or text notes'}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {docKind !== 'none' && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            >
              Replace
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close document viewer"
              className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Viewer Stage */}
      <div className="relative flex-1 overflow-auto p-4">
        {errorMsg && (
          <div className="mb-3 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
            {errorMsg}
          </div>
        )}

        {docKind === 'none' ? (
          <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white px-6 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
            <Upload className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
            <p className="mt-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Upload study material
            </p>
            <p className="mt-1 max-w-xs text-xs text-zinc-500 dark:text-zinc-400">
              Drop a textbook PDF, handwritten notes photo, screenshot, or text file. Processed right in your browser for privacy and speed.
            </p>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-500"
            >
              Choose File
            </button>
            <div className="mt-5 flex items-center gap-4 text-[11px] text-zinc-500 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5" /> PDF</span>
              <span className="inline-flex items-center gap-1"><ImageIcon className="h-3.5 w-3.5" /> Image</span>
              <span className="inline-flex items-center gap-1"><Crop className="h-3.5 w-3.5" /> Region Select</span>
            </div>
          </div>
        ) : docKind === 'text' ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-4 text-sm leading-7 text-zinc-800 whitespace-pre-wrap dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
            {textContent}
          </div>
        ) : (
          <div className="relative mx-auto w-fit overflow-hidden rounded-lg border border-zinc-300 bg-white shadow-sm dark:border-zinc-700">
            {docKind === 'pdf' && <canvas ref={canvasRef} className="block max-w-full" />}
            {docKind === 'image' && imageUrl && (
              <img
                ref={imgRef}
                src={imageUrl}
                alt={fileName}
                className="block max-h-[65vh] max-w-full select-none"
                draggable={false}
              />
            )}

            {/* Drag-to-Select Overlay */}
            <div
              ref={overlayRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className="absolute inset-0 cursor-crosshair touch-none"
            >
              {selection && (
                <div
                  className="pointer-events-none absolute border-2 border-emerald-500 bg-emerald-500/15"
                  style={{
                    left: `${selection.x * 100}%`,
                    top: `${selection.y * 100}%`,
                    width: `${selection.w * 100}%`,
                    height: `${selection.h * 100}%`,
                  }}
                />
              )}
            </div>

            {loading && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Document Controls */}
      {docKind !== 'none' && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
          {docKind === 'pdf' ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                disabled={pageNumber <= 1}
                aria-label="Previous page"
                className="rounded-lg border border-zinc-200 p-1.5 text-zinc-700 disabled:opacity-35 dark:border-zinc-700 dark:text-zinc-200"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 font-mono-tabular text-xs text-zinc-600 dark:text-zinc-300">
                {pageNumber} / {numPages}
              </span>
              <button
                type="button"
                onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
                disabled={pageNumber >= numPages}
                aria-label="Next page"
                className="rounded-lg border border-zinc-200 p-1.5 text-zinc-700 disabled:opacity-35 dark:border-zinc-700 dark:text-zinc-200"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              {selection ? 'Region selected' : 'Full document active'}
            </span>
          )}

          <div className="flex items-center gap-2">
            {selection && (
              <button
                type="button"
                onClick={() => setSelection(null)}
                className="rounded-lg px-2.5 py-1.5 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                Clear box
              </button>
            )}
            <button
              type="button"
              onClick={handleExplainRegion}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{selection ? 'Explain Selection' : 'Explain Page'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
