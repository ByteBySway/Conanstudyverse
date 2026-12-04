import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Circle,
  Eraser,
  FileUp,
  Hand,
  Highlighter,
  Image as ImageIcon,
  Loader2,
  MousePointerClick,
  Sparkles,
  Square,
  Type as TypeIcon,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  cropSelectionToJpeg,
  extractRegionAndContextText,
  loadPdfFromFile,
  MAX_IMAGE_FILE_BYTES,
  renderPdfPageToCanvas,
  type NormalizedRect,
  type PdfTextBox,
} from '../../lib/pdfDocumentEngine';
import type {
  CapturedDocumentSelection,
  LearnSelectionTool,
  LearnViewerMode,
} from '../../types/learn';

interface Point {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

type AnnotationShape =
  | { id: string; tool: 'rect'; rect: NormalizedRect }
  | { id: string; tool: 'circle'; cx: number; cy: number; rx: number; ry: number }
  | { id: string; tool: 'highlight'; points: Point[] };

interface SampleSheet {
  id: string;
  label: string;
  subject: string;
  title: string;
  lines: string[];
  formula: string;
  question: string;
}

const SAMPLE_STUDY_SHEETS: SampleSheet[] = [
  {
    id: 'physics-ohm',
    label: 'Physics: Ohm’s Law',
    subject: 'Class 10 Physics · Electricity',
    title: 'Ohm’s Law & Resistors in Series',
    lines: [
      'At constant temperature, the current (I) flowing through a metallic conductor is directly proportional to the potential difference (V) across its ends.',
      'Three resistors R1 = 2 Ω, R2 = 3 Ω, and R3 = 5 Ω are connected in series across a 20 V battery.',
    ],
    formula: 'V = I × R   |   R_eq = R1 + R2 + R3',
    question: 'Q: Find the total equivalent resistance, the total current flowing in the circuit, and the voltage drop across the 3 Ω resistor.',
  },
  {
    id: 'maths-quadratic',
    label: 'Maths: Quadratic Graph',
    subject: 'Class 10 Mathematics · Quadratic Equations',
    title: 'Roots & Parabola of a Quadratic Polynomial',
    lines: [
      'A quadratic polynomial p(x) = ax² + bx + c (a ≠ 0) represents a parabola whose x-intercepts are the real zeroes of the equation.',
      'Consider the quadratic polynomial p(x) = x² − 4x + 3.',
    ],
    formula: 'x = (−b ± √(b² − 4ac)) / 2a',
    question: 'Q: Factorise x² − 4x + 3, find its zeroes and vertex, and sketch the graph showing where it crosses the x-axis.',
  },
  {
    id: 'bio-photosynthesis',
    label: 'Biology: Photosynthesis',
    subject: 'Class 10 Biology · Life Processes',
    title: 'Mechanism of Photosynthesis in Chloroplasts',
    lines: [
      'Autotrophic plants convert solar energy into chemical energy inside chlorophyll-containing chloroplasts.',
      'Key events: (1) Absorption of light energy by chlorophyll, (2) Splitting of water (photolysis) into H₂ and O₂, (3) Reduction of CO₂ into glucose (C₆H₁₂O₆).',
    ],
    formula: '6CO₂ + 12H₂O —(Sunlight / Chlorophyll)→ C₆H₁₂O₆ + 6O₂ + 6H₂O',
    question: 'Q: Explain why stomatal opening and light-dependent splitting of water are both essential for glucose formation.',
  },
];

function computeAnnotationBounds(annotations: AnnotationShape[]): NormalizedRect | null {
  if (annotations.length === 0) return null;
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;

  for (const ann of annotations) {
    if (ann.tool === 'rect') {
      minX = Math.min(minX, ann.rect.x);
      minY = Math.min(minY, ann.rect.y);
      maxX = Math.max(maxX, ann.rect.x + ann.rect.w);
      maxY = Math.max(maxY, ann.rect.y + ann.rect.h);
    } else if (ann.tool === 'circle') {
      minX = Math.min(minX, ann.cx - ann.rx);
      minY = Math.min(minY, ann.cy - ann.ry);
      maxX = Math.max(maxX, ann.cx + ann.rx);
      maxY = Math.max(maxY, ann.cy + ann.ry);
    } else if (ann.tool === 'highlight') {
      for (const pt of ann.points) {
        minX = Math.min(minX, pt.x - 0.015);
        minY = Math.min(minY, pt.y - 0.015);
        maxX = Math.max(maxX, pt.x + 0.015);
        maxY = Math.max(maxY, pt.y + 0.015);
      }
    }
  }

  minX = Math.max(0, minX);
  minY = Math.max(0, minY);
  maxX = Math.min(1, maxX);
  maxY = Math.min(1, maxY);

  const w = maxX - minX;
  const h = maxY - minY;
  if (w < 0.015 || h < 0.015) return null;
  return { x: minX, y: minY, w, h };
}

function drawSampleSheetToCanvas(canvas: HTMLCanvasElement, sample: SampleSheet): PdfTextBox[] {
  const width = 760;
  const height = 940;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  ctx.scale(dpr, dpr);

  // Crisp textbook paper sheet
  ctx.fillStyle = '#fcfcfd';
  ctx.fillRect(0, 0, width, height);

  // Subtle top rule
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(48, 52, width - 96, 2);

  ctx.fillStyle = '#3b82f6';
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(sample.subject.toUpperCase(), 48, 82);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(sample.title, 48, 122);

  const boxes: PdfTextBox[] = [
    { str: sample.title, x: 48 / width, y: 96 / height, w: 580 / width, h: 34 / height },
  ];

  const wrapText = (
    text: string,
    x: number,
    startY: number,
    maxW: number,
    lineHeight: number,
    color: string,
    font: string,
  ): number => {
    ctx.fillStyle = color;
    ctx.font = font;
    const words = text.split(' ');
    let line = '';
    let y = startY;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, y);
        boxes.push({ str: line, x: x / width, y: (y - 16) / height, w: maxW / width, h: lineHeight / height });
        line = word;
        y += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, x, y);
      boxes.push({ str: line, x: x / width, y: (y - 16) / height, w: maxW / width, h: lineHeight / height });
      y += lineHeight;
    }
    return y;
  };

  let curY = 175;
  for (const para of sample.lines) {
    curY = wrapText(para, 48, curY, width - 96, 30, '#334155', '400 17px "Plus Jakarta Sans", sans-serif');
    curY += 18;
  }

  // Formula box
  ctx.fillStyle = '#f1f5f9';
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(48, curY + 6, width - 96, 78, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '600 19px "IBM Plex Mono", monospace';
  ctx.fillText(sample.formula, 72, curY + 52);
  boxes.push({
    str: sample.formula,
    x: 48 / width,
    y: (curY + 12) / height,
    w: (width - 96) / width,
    h: 68 / height,
  });

  curY += 126;

  // Practice question box
  ctx.fillStyle = '#eff6ff';
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(48, curY, width - 96, 150, 10);
  ctx.fill();
  ctx.stroke();

  wrapText(
    sample.question,
    72,
    curY + 42,
    width - 144,
    30,
    '#0f172a',
    '600 17px "Plus Jakarta Sans", sans-serif',
  );

  // Subtle textbook footer
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('CONAN LEARN · Practice Textbook Sheet — Select any region and press TEACH ME', 48, height - 40);

  return boxes;
}

interface PdfPageTextData {
  textBoxes: PdfTextBox[];
  fullPageText: string;
}

interface PdfScrollPageProps {
  pdfDoc: PDFDocumentProxy;
  pageNum: number;
  totalPages: number;
  zoom: number;
  estimatedWidth: number;
  estimatedHeight: number;
  viewportRef: RefObject<HTMLDivElement | null>;
  viewerMode: LearnViewerMode;
  isSelectedPage: boolean;
  annotations: AnnotationShape[];
  draftAnn: AnnotationShape | null;
  selectedTextIndices: number[];
  textBoxes: PdfTextBox[];
  onRegisterPageEl: (pageNum: number, el: HTMLDivElement | null) => void;
  onRegisterCanvas: (pageNum: number, canvas: HTMLCanvasElement | null) => void;
  onPageMetaReady: (pageNum: number, data: PdfPageTextData) => void;
  onPageVisible: (pageNum: number, ratio: number) => void;
  onOverlayPointerDown: (pageNum: number, e: ReactPointerEvent<HTMLDivElement>) => void;
  onOverlayPointerMove: (pageNum: number, e: ReactPointerEvent<HTMLDivElement>) => void;
  onOverlayPointerUp: (pageNum: number, e: ReactPointerEvent<HTMLDivElement>) => void;
  onToggleTextBox: (pageNum: number, idx: number) => void;
  renderShapeSvg: (shape: AnnotationShape, isDraft?: boolean) => ReactNode;
}

function PdfScrollPage({
  pdfDoc,
  pageNum,
  totalPages,
  zoom,
  estimatedWidth,
  estimatedHeight,
  viewportRef,
  viewerMode,
  isSelectedPage,
  annotations,
  draftAnn,
  selectedTextIndices,
  textBoxes,
  onRegisterPageEl,
  onRegisterCanvas,
  onPageMetaReady,
  onPageVisible,
  onOverlayPointerDown,
  onOverlayPointerMove,
  onOverlayPointerUp,
  onToggleTextBox,
  renderShapeSvg,
}: PdfScrollPageProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [shouldRender, setShouldRender] = useState(pageNum <= 2);
  const [isRendering, setIsRendering] = useState(false);
  const [hasRenderedOnce, setHasRenderedOnce] = useState(false);

  const setWrapperNode = useCallback(
    (node: HTMLDivElement | null) => {
      wrapperRef.current = node;
      onRegisterPageEl(pageNum, node);
    },
    [onRegisterPageEl, pageNum],
  );

  const setCanvasNode = useCallback(
    (node: HTMLCanvasElement | null) => {
      canvasRef.current = node;
      onRegisterCanvas(pageNum, node);
    },
    [onRegisterCanvas, pageNum],
  );

  // Lazy-render pages near the scroll viewport and track active visible page
  useEffect(() => {
    const el = wrapperRef.current;
    const root = viewportRef.current;
    if (!el || !root) return;

    const preloadObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldRender(true);
        }
      },
      { root, rootMargin: '480px 0px', threshold: 0.01 },
    );
    preloadObserver.observe(el);

    const visibleObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          onPageVisible(pageNum, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
      },
      { root, threshold: [0, 0.2, 0.45, 0.7, 0.95] },
    );
    visibleObserver.observe(el);

    return () => {
      preloadObserver.disconnect();
      visibleObserver.disconnect();
    };
  }, [onPageVisible, pageNum, viewportRef]);

  useEffect(() => {
    if (!shouldRender || !canvasRef.current) return;
    let cancelled = false;
    setIsRendering(true);

    void renderPdfPageToCanvas(pdfDoc, pageNum, canvasRef.current, 1.15 * zoom)
      .then((res) => {
        if (cancelled) return;
        setHasRenderedOnce(true);
        setIsRendering(false);
        onPageMetaReady(pageNum, {
          textBoxes: res.textBoxes,
          fullPageText: res.fullPageText,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setIsRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [onPageMetaReady, pageNum, pdfDoc, shouldRender, zoom]);

  const isScrollMode = viewerMode === 'scroll';

  return (
    <div ref={setWrapperNode} className="flex flex-col items-center">
      {totalPages > 1 && (
        <div className="mb-1.5 flex w-full max-w-full items-center justify-between px-1 text-[11px] font-medium text-slate-500">
          <span>
            Page {pageNum} of {totalPages}
          </span>
          {isSelectedPage && (annotations.length > 0 || selectedTextIndices.length > 0) && (
            <span className="text-blue-400">Selection active</span>
          )}
        </div>
      )}

      <div
        className="relative inline-block rounded-md bg-white shadow-[0_18px_50px_rgba(0,0,0,0.55)]"
        style={
          !hasRenderedOnce
            ? {
                width: `${Math.round(estimatedWidth * zoom)}px`,
                minHeight: `${Math.round(estimatedHeight * zoom)}px`,
              }
            : undefined
        }
      >
        <canvas
          ref={setCanvasNode}
          className="block rounded-md border border-white/15 bg-white select-none"
        />

        {/* Interactive Annotation & Text Selection Layer — pointer-events-none in Scroll mode! */}
        <div
          onPointerDown={(e) => onOverlayPointerDown(pageNum, e)}
          onPointerMove={(e) => onOverlayPointerMove(pageNum, e)}
          onPointerUp={(e) => onOverlayPointerUp(pageNum, e)}
          onPointerCancel={(e) => onOverlayPointerUp(pageNum, e)}
          className={`absolute inset-0 z-10 ${
            isScrollMode
              ? 'pointer-events-none'
              : viewerMode === 'text'
                ? 'cursor-text'
                : 'cursor-crosshair touch-none'
          }`}
        >
          <svg
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            className="pointer-events-none h-full w-full"
          >
            {isSelectedPage && annotations.map((ann) => renderShapeSvg(ann, false))}
            {isSelectedPage && draftAnn && renderShapeSvg(draftAnn, true)}
          </svg>

          {!isScrollMode && viewerMode === 'text' && textBoxes.length > 0 && (
            <div className="absolute inset-0">
              {textBoxes.map((box, idx) => {
                const selected = isSelectedPage && selectedTextIndices.includes(idx);
                return (
                  <button
                    key={`${pageNum}-${idx}-${box.x.toFixed(3)}`}
                    type="button"
                    onClick={() => onToggleTextBox(pageNum, idx)}
                    title={box.str}
                    style={{
                      left: `${box.x * 100}%`,
                      top: `${box.y * 100}%`,
                      width: `${box.w * 100}%`,
                      height: `${box.h * 100}%`,
                    }}
                    className={`absolute rounded-sm transition-colors ${
                      selected
                        ? 'bg-blue-500/35 ring-1 ring-blue-400'
                        : 'bg-transparent hover:bg-blue-400/18'
                    }`}
                  />
                );
              })}
            </div>
          )}
        </div>

        {isRendering && !hasRenderedOnce && (
          <div className="absolute inset-0 z-20 flex items-center justify-center rounded-md bg-[#0b0e16]/75">
            <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#0b0e16] px-3.5 py-2 text-xs text-slate-200">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-400" aria-hidden="true" />
              <span>Loading page {pageNum}…</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface LearnDocumentViewerProps {
  isTeaching: boolean;
  onTeachSelection: (capture: CapturedDocumentSelection) => void;
  onDocumentChanged?: () => void;
}

export function LearnDocumentViewer({
  isTeaching,
  onTeachSelection,
  onDocumentChanged,
}: LearnDocumentViewerProps) {
  const [docKind, setDocKind] = useState<'none' | 'pdf' | 'image' | 'sample'>('none');
  const [docName, setDocName] = useState('');
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [pdfBaseSize, setPdfBaseSize] = useState<{ width: number; height: number }>({
    width: 680,
    height: 880,
  });
  const [imageUrl, setImageUrl] = useState('');
  const [activeSample, setActiveSample] = useState<SampleSheet | null>(null);

  const [zoom, setZoom] = useState(1);
  // Start in Scroll mode by default so students freely scroll & read before selecting!
  const [viewerMode, setViewerMode] = useState<LearnViewerMode>('scroll');
  const [lastSelectionTool, setLastSelectionTool] = useState<LearnSelectionTool>('rect');
  const [selectionPageNumber, setSelectionPageNumber] = useState(1);
  const [annotations, setAnnotations] = useState<AnnotationShape[]>([]);
  const [draftAnn, setDraftAnn] = useState<AnnotationShape | null>(null);
  const [selectedTextIndices, setSelectedTextIndices] = useState<number[]>([]);
  const [pageTextMap, setPageTextMap] = useState<Record<number, PdfPageTextData>>({});

  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const [docError, setDocError] = useState('');
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isMousePanning, setIsMousePanning] = useState(false);

  const pdfInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement>(null);
  const imageElRef = useRef<HTMLImageElement>(null);

  const pdfPageElsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const pdfCanvasesRef = useRef<Map<number, HTMLCanvasElement>>(new Map());
  const visibleRatiosRef = useRef<Map<number, number>>(new Map());

  const dragOriginRef = useRef<Point | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const panStartRef = useRef<{ x: number; y: number; scrollLeft: number; scrollTop: number } | null>(
    null,
  );

  const isScrollMode = viewerMode === 'scroll';
  const activePageTextData = pageTextMap[pageNumber];
  const hasAnySelectableText = useMemo(
    () =>
      docKind === 'pdf' ||
      docKind === 'sample' ||
      (activePageTextData?.textBoxes.length ?? 0) > 0,
    [docKind, activePageTextData],
  );

  // Clean up previous blob URLs on unmount or image switch
  useEffect(() => {
    return () => {
      if (imageUrl.startsWith('blob:')) {
        URL.revokeObjectURL(imageUrl);
      }
    };
  }, [imageUrl]);

  // Clean up previous PDF document proxy
  useEffect(() => {
    return () => {
      if (pdfDoc) {
        const disposable = pdfDoc as PDFDocumentProxy & { destroy?: () => Promise<void> };
        if (typeof disposable.destroy === 'function') {
          void disposable.destroy().catch(() => undefined);
        } else {
          void pdfDoc.cleanup().catch(() => undefined);
        }
      }
    };
  }, [pdfDoc]);

  // Render sample textbook sheet on canvas
  useEffect(() => {
    if (docKind !== 'sample' || !activeSample || !sampleCanvasRef.current) return;
    const boxes = drawSampleSheetToCanvas(sampleCanvasRef.current, activeSample);
    setPageTextMap({
      1: {
        textBoxes: boxes,
        fullPageText: [
          activeSample.title,
          ...activeSample.lines,
          activeSample.formula,
          activeSample.question,
        ].join(' '),
      },
    });
  }, [docKind, activeSample]);

  const clearSelection = useCallback(() => {
    setAnnotations([]);
    setDraftAnn(null);
    setSelectedTextIndices([]);
  }, []);

  const selectToolMode = useCallback((mode: LearnViewerMode) => {
    setViewerMode(mode);
    if (mode !== 'scroll') {
      setLastSelectionTool(mode);
    }
  }, []);

  const handleRegisterPageEl = useCallback((pNum: number, el: HTMLDivElement | null) => {
    if (el) {
      pdfPageElsRef.current.set(pNum, el);
    } else {
      pdfPageElsRef.current.delete(pNum);
    }
  }, []);

  const handleRegisterCanvas = useCallback((pNum: number, canvas: HTMLCanvasElement | null) => {
    if (canvas) {
      pdfCanvasesRef.current.set(pNum, canvas);
    } else {
      pdfCanvasesRef.current.delete(pNum);
    }
  }, []);

  const handlePageMetaReady = useCallback((pNum: number, data: PdfPageTextData) => {
    setPageTextMap((prev) => ({ ...prev, [pNum]: data }));
  }, []);

  const handlePageVisible = useCallback((pNum: number, ratio: number) => {
    if (ratio <= 0) {
      visibleRatiosRef.current.delete(pNum);
    } else {
      visibleRatiosRef.current.set(pNum, ratio);
    }
    let bestPage = pNum;
    let bestRatio = -1;
    visibleRatiosRef.current.forEach((r, pg) => {
      if (r > bestRatio || (r === bestRatio && pg < bestPage)) {
        bestRatio = r;
        bestPage = pg;
      }
    });
    if (bestRatio > 0) {
      setPageNumber(bestPage);
    }
  }, []);

  const scrollToPdfPage = useCallback((targetPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, targetPage));
    setPageNumber(clamped);
    const pageEl = pdfPageElsRef.current.get(clamped);
    if (pageEl) {
      pageEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [totalPages]);

  const handleLoadFile = useCallback(
    async (file: File) => {
      setDocError('');
      clearSelection();
      setViewerMode('scroll'); // Always open new documents in Scroll mode first
      setPageTextMap({});
      visibleRatiosRef.current.clear();
      pdfCanvasesRef.current.clear();
      pdfPageElsRef.current.clear();
      onDocumentChanged?.();

      const lowerName = file.name.toLowerCase();
      const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
      const isImage =
        file.type === 'image/jpeg' ||
        file.type === 'image/png' ||
        file.type === 'image/webp' ||
        /\.(jpe?g|png|webp)$/i.test(lowerName);

      if (!isPdf && !isImage) {
        setDocError('Please upload a PDF document or a JPG, PNG, or WebP image.');
        return;
      }

      if (isPdf) {
        setIsLoadingDoc(true);
        try {
          const loaded = await loadPdfFromFile(file);
          // Read first page dimensions so placeholder cards match aspect ratio cleanly
          try {
            const firstPage = await loaded.getPage(1);
            const vp = firstPage.getViewport({ scale: 1.15 });
            setPdfBaseSize({
              width: Math.max(360, Math.round(vp.width)),
              height: Math.max(460, Math.round(vp.height)),
            });
          } catch {
            setPdfBaseSize({ width: 680, height: 880 });
          }

          setActiveSample(null);
          setImageUrl('');
          setPdfDoc(loaded);
          setDocName(file.name);
          setTotalPages(loaded.numPages);
          setPageNumber(1);
          setSelectionPageNumber(1);
          setZoom(1);
          setDocKind('pdf');
          setIsLoadingDoc(false);
          viewportRef.current?.scrollTo({ top: 0, left: 0 });
        } catch (err) {
          setDocError(err instanceof Error ? err.message : 'Could not open this PDF.');
          setIsLoadingDoc(false);
        }
        return;
      }

      if (file.size > MAX_IMAGE_FILE_BYTES) {
        setDocError('Image exceeds 15 MB. Please select a smaller photo or screenshot.');
        return;
      }

      const objectUrl = URL.createObjectURL(file);
      setPdfDoc(null);
      setActiveSample(null);
      setImageUrl(objectUrl);
      setDocName(file.name || 'Captured Study Photo');
      setPageNumber(1);
      setSelectionPageNumber(1);
      setTotalPages(1);
      setZoom(1);
      setDocKind('image');
      viewportRef.current?.scrollTo({ top: 0, left: 0 });
    },
    [clearSelection, onDocumentChanged],
  );

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void handleLoadFile(file);
  };

  const handleOpenSample = (sample: SampleSheet) => {
    setDocError('');
    clearSelection();
    setViewerMode('scroll'); // Let student read/scroll first, then select
    setPdfDoc(null);
    setImageUrl('');
    pdfCanvasesRef.current.clear();
    pdfPageElsRef.current.clear();
    visibleRatiosRef.current.clear();
    onDocumentChanged?.();
    setActiveSample(sample);
    setDocName(sample.label);
    setPageNumber(1);
    setSelectionPageNumber(1);
    setTotalPages(1);
    setZoom(1);
    setDocKind('sample');
    viewportRef.current?.scrollTo({ top: 0, left: 0 });
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) void handleLoadFile(file);
  };

  // Desktop click-and-drag panning in Scroll mode (touch uses native silky OS scroll)
  const handleViewportMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!isScrollMode || docKind === 'none' || e.button !== 0) return;
    const vp = viewportRef.current;
    if (!vp) return;
    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      scrollLeft: vp.scrollLeft,
      scrollTop: vp.scrollTop,
    };
    setIsMousePanning(true);
  };

  const handleViewportMouseMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!panStartRef.current || !viewportRef.current) return;
    const dx = e.clientX - panStartRef.current.x;
    const dy = e.clientY - panStartRef.current.y;
    viewportRef.current.scrollLeft = panStartRef.current.scrollLeft - dx;
    viewportRef.current.scrollTop = panStartRef.current.scrollTop - dy;
  };

  const stopViewportPan = () => {
    if (panStartRef.current) {
      panStartRef.current = null;
      setIsMousePanning(false);
    }
  };

  const getNormalizedPoint = (e: ReactPointerEvent<HTMLDivElement>): Point | null => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleOverlayPointerDown = useCallback(
    (pNum: number, e: ReactPointerEvent<HTMLDivElement>) => {
      if (viewerMode === 'scroll' || viewerMode === 'text' || docKind === 'none') return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const pt = getNormalizedPoint(e);
      if (!pt) return;

      // If student begins selecting on a different PDF page, move selection cleanly to that page
      if (selectionPageNumber !== pNum) {
        setAnnotations([]);
        setSelectedTextIndices([]);
        setSelectionPageNumber(pNum);
      }

      activePointerIdRef.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragOriginRef.current = pt;

      const id = `ann_${Date.now().toString(36)}`;
      if (viewerMode === 'rect') {
        setDraftAnn({ id, tool: 'rect', rect: { x: pt.x, y: pt.y, w: 0, h: 0 } });
      } else if (viewerMode === 'circle') {
        setDraftAnn({ id, tool: 'circle', cx: pt.x, cy: pt.y, rx: 0, ry: 0 });
      } else if (viewerMode === 'highlight') {
        setDraftAnn({ id, tool: 'highlight', points: [pt] });
      }
    },
    [docKind, selectionPageNumber, viewerMode],
  );

  const handleOverlayPointerMove = useCallback(
    (_pNum: number, e: ReactPointerEvent<HTMLDivElement>) => {
      if (activePointerIdRef.current !== e.pointerId || !dragOriginRef.current) return;
      const pt = getNormalizedPoint(e);
      if (!pt) return;
      const origin = dragOriginRef.current;

      setDraftAnn((prev) => {
        if (!prev) return null;
        if (prev.tool === 'rect') {
          const x = Math.min(origin.x, pt.x);
          const y = Math.min(origin.y, pt.y);
          return {
            ...prev,
            rect: { x, y, w: Math.abs(pt.x - origin.x), h: Math.abs(pt.y - origin.y) },
          };
        }
        if (prev.tool === 'circle') {
          return {
            ...prev,
            cx: (origin.x + pt.x) / 2,
            cy: (origin.y + pt.y) / 2,
            rx: Math.abs(pt.x - origin.x) / 2,
            ry: Math.abs(pt.y - origin.y) / 2,
          };
        }
        if (prev.tool === 'highlight') {
          const last = prev.points[prev.points.length - 1];
          if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.004) {
            return prev;
          }
          return { ...prev, points: [...prev.points, pt] };
        }
        return prev;
      });
    },
    [],
  );

  const handleOverlayPointerUp = useCallback(
    (_pNum: number, e: ReactPointerEvent<HTMLDivElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      activePointerIdRef.current = null;
      dragOriginRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      setDraftAnn((currentDraft) => {
        if (currentDraft) {
          const bounds = computeAnnotationBounds([currentDraft]);
          if (bounds) {
            setAnnotations((prev) =>
              currentDraft.tool === 'highlight'
                ? [...prev, currentDraft]
                : [...prev.filter((a) => a.tool === 'highlight'), currentDraft],
            );
          }
        }
        return null;
      });
    },
    [],
  );

  const handleToggleTextBox = useCallback(
    (pNum: number, idx: number) => {
      if (selectionPageNumber !== pNum) {
        setAnnotations([]);
        setSelectionPageNumber(pNum);
        setSelectedTextIndices([idx]);
        return;
      }
      setSelectedTextIndices((prev) =>
        prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx].sort((a, b) => a - b),
      );
    },
    [selectionPageNumber],
  );

  const selectionPageTextBoxes = pageTextMap[selectionPageNumber]?.textBoxes ?? [];

  const selectionBounds = useMemo<NormalizedRect | null>(() => {
    const annBounds = computeAnnotationBounds(annotations);
    if (annBounds) return annBounds;

    if (selectedTextIndices.length > 0 && selectionPageTextBoxes.length > 0) {
      let minX = 1;
      let minY = 1;
      let maxX = 0;
      let maxY = 0;
      for (const idx of selectedTextIndices) {
        const b = selectionPageTextBoxes[idx];
        if (!b) continue;
        minX = Math.min(minX, b.x);
        minY = Math.min(minY, b.y);
        maxX = Math.max(maxX, b.x + b.w);
        maxY = Math.max(maxY, b.y + b.h);
      }
      if (maxX > minX && maxY > minY) {
        return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
      }
    }
    return null;
  }, [annotations, selectedTextIndices, selectionPageTextBoxes]);

  const hasSelection = Boolean(selectionBounds);

  const handleTriggerTeachMe = () => {
    if (docKind === 'none' || isTeaching) return;
    setDocError('');

    const targetPage = hasSelection ? selectionPageNumber : pageNumber;
    const sourceEl =
      docKind === 'image'
        ? imageElRef.current
        : docKind === 'pdf'
          ? pdfCanvasesRef.current.get(targetPage) ?? null
          : sampleCanvasRef.current;

    if (!sourceEl) {
      setDocError('This page is still rendering. Please wait a second and tap Teach Me again.');
      return;
    }

    const pageData = pageTextMap[targetPage];
    const targetTextBoxes = pageData?.textBoxes ?? [];
    const targetFullText = pageData?.fullPageText ?? '';

    try {
      const crop = cropSelectionToJpeg(sourceEl, hasSelection ? selectionBounds : null);
      let extractedText = '';
      let surroundingContext = '';

      if (hasSelection && selectedTextIndices.length > 0 && targetTextBoxes.length > 0) {
        extractedText = selectedTextIndices
          .map((i) => targetTextBoxes[i]?.str || '')
          .filter(Boolean)
          .join(' ')
          .trim();
        if (selectionBounds) {
          surroundingContext = extractRegionAndContextText(targetTextBoxes, selectionBounds)
            .surroundingContext;
        }
      } else if (hasSelection && selectionBounds && targetTextBoxes.length > 0) {
        const extracted = extractRegionAndContextText(targetTextBoxes, selectionBounds);
        extractedText = extracted.extractedText;
        surroundingContext = extracted.surroundingContext;
      } else if (targetFullText) {
        extractedText = targetFullText.slice(0, 3200);
      }

      onTeachSelection({
        imageDataUrl: crop.imageDataUrl,
        mimeType: crop.mimeType,
        base64Data: crop.base64Data,
        extractedText,
        surroundingContext,
        pageNumber: targetPage,
        totalPages,
        documentName: docName || 'Study Document',
        documentKind: docKind,
        selectionMethod: hasSelection
          ? viewerMode === 'scroll'
            ? lastSelectionTool
            : viewerMode
          : 'full-page',
      });
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Unable to capture the selected portion.');
    }
  };

  const renderShapeSvg = useCallback((shape: AnnotationShape, isDraft = false) => {
    const strokeOpacity = isDraft ? 0.85 : 1;
    if (shape.tool === 'rect') {
      return (
        <rect
          key={shape.id}
          x={shape.rect.x * 1000}
          y={shape.rect.y * 1000}
          width={shape.rect.w * 1000}
          height={shape.rect.h * 1000}
          rx={8}
          fill="rgba(59, 130, 246, 0.14)"
          stroke="#3b82f6"
          strokeOpacity={strokeOpacity}
          strokeWidth={3}
          strokeDasharray={isDraft ? '8 6' : undefined}
        />
      );
    }
    if (shape.tool === 'circle') {
      return (
        <ellipse
          key={shape.id}
          cx={shape.cx * 1000}
          cy={shape.cy * 1000}
          rx={Math.max(4, shape.rx * 1000)}
          ry={Math.max(4, shape.ry * 1000)}
          fill="rgba(59, 130, 246, 0.14)"
          stroke="#3b82f6"
          strokeOpacity={strokeOpacity}
          strokeWidth={3}
          strokeDasharray={isDraft ? '8 6' : undefined}
        />
      );
    }
    const pathD = shape.points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${(p.x * 1000).toFixed(1)} ${(p.y * 1000).toFixed(1)}`)
      .join(' ');
    return (
      <path
        key={shape.id}
        d={pathD}
        fill="none"
        stroke="rgba(59, 130, 246, 0.45)"
        strokeWidth={22}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }, []);

  const pageNumbers = useMemo(
    () => Array.from({ length: totalPages }, (_, i) => i + 1),
    [totalPages],
  );

  return (
    <section
      aria-label="Study document viewer and selection canvas"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
      className="relative flex h-full min-h-0 flex-col bg-[#080a0f]"
    >
      {/* Hidden File Inputs */}
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Document & Annotation Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-white/10 bg-[#0b0d13] px-2.5 py-2 sm:gap-2 sm:px-3">
        {/* Upload Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => pdfInputRef.current?.click()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:border-blue-400/50 hover:bg-white/[0.08] whitespace-nowrap sm:min-h-[38px]"
          >
            <FileUp className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
            <span className="sm:hidden">PDF</span>
            <span className="hidden sm:inline">Upload PDF</span>
          </button>

          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            aria-label="Upload textbook image"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:border-blue-400/50 hover:bg-white/[0.08] whitespace-nowrap sm:min-h-[38px]"
          >
            <ImageIcon className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
            <span className="hidden sm:inline">Image</span>
          </button>

          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            title="Capture page photo with device camera"
            aria-label="Capture textbook page with camera"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:border-blue-400/50 hover:bg-white/[0.08] whitespace-nowrap sm:min-h-[38px]"
          >
            <Camera className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
            <span className="hidden xl:inline">Camera</span>
          </button>
        </div>

        {/* Scroll First + Selection Tool Segmented Controls */}
        {docKind !== 'none' && (
          <div
            role="toolbar"
            aria-label="Scroll and region selection tools"
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#06070b] p-0.5"
          >
            <button
              type="button"
              onClick={() => selectToolMode('scroll')}
              title="Scroll and read through the document freely"
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                isScrollMode
                  ? 'bg-white text-slate-950'
                  : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <Hand className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Scroll</span>
            </button>

            <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-white/12" />

            {(
              [
                { id: 'rect', label: 'Box', icon: Square },
                { id: 'circle', label: 'Circle', icon: Circle },
                { id: 'highlight', label: 'Highlight', icon: Highlighter },
                { id: 'text', label: 'Text', icon: TypeIcon },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = viewerMode === item.id;
              const disabled = item.id === 'text' && !hasAnySelectableText;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => selectToolMode(item.id)}
                  title={
                    disabled
                      ? 'Text selection is available on selectable PDFs'
                      : `${item.label} selection tool`
                  }
                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-35 ${
                    active
                      ? 'bg-blue-500 text-white'
                      : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Undo / Clear / Zoom */}
        {docKind !== 'none' && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                if (annotations.length > 0) {
                  setAnnotations((prev) => prev.slice(0, -1));
                } else if (selectedTextIndices.length > 0) {
                  setSelectedTextIndices((prev) => prev.slice(0, -1));
                }
              }}
              disabled={annotations.length === 0 && selectedTextIndices.length === 0}
              aria-label="Undo last annotation"
              title="Undo"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white disabled:opacity-30"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={clearSelection}
              disabled={!hasSelection}
              aria-label="Clear selection"
              title="Clear selection"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white disabled:opacity-30"
            >
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <div className="ml-1 flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#06070b] px-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                aria-label="Zoom out"
                className="flex h-8 w-8 items-center justify-center text-slate-300 hover:text-white"
              >
                <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="min-w-[42px] text-center font-mono text-[11px] text-slate-300 tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
                aria-label="Zoom in"
                className="flex h-8 w-8 items-center justify-center text-slate-300 hover:text-white"
              >
                <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Drag Drop Overlay */}
      {isDraggingOver && (
        <div className="pointer-events-none absolute inset-3 z-30 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-blue-400 bg-[#06080f]/92 text-center">
          <FileUp className="mb-2 h-8 w-8 text-blue-400" aria-hidden="true" />
          <p className="text-sm font-semibold text-white">Drop PDF or textbook image here</p>
          <p className="mt-1 text-xs text-slate-400">Rendered locally in your browser</p>
        </div>
      )}

      {/* Error Notice */}
      {docError && (
        <div
          role="alert"
          className="border-b border-rose-400/25 bg-rose-500/10 px-4 py-2 text-xs text-rose-200"
        >
          {docError}
        </div>
      )}

      {/* Clear Plain-Language Step Guide when Document is Open */}
      {docKind !== 'none' && (
        <div className="flex items-center justify-between gap-2 border-b border-white/8 bg-[#090b11] px-3 py-2 text-xs">
          <span className="text-slate-200">
            {isScrollMode ? (
              <>
                <span className="font-semibold text-white">Reading mode</span> — Scroll to find your
                question, then tap{' '}
                <button
                  type="button"
                  onClick={() => selectToolMode(lastSelectionTool)}
                  className="font-semibold text-blue-300 underline underline-offset-2 hover:text-blue-200"
                >
                  Select Area
                </button>
                .
              </>
            ) : (
              <>
                <span className="font-semibold text-blue-300">Select mode</span> —{' '}
                {viewerMode === 'text'
                  ? 'Tap lines to pick text,'
                  : 'Draw a box around the part you want explained,'}{' '}
                then tap <span className="font-semibold text-white">Teach Me</span>.
              </>
            )}
          </span>
          <button
            type="button"
            onClick={() => selectToolMode(isScrollMode ? lastSelectionTool : 'scroll')}
            className={`shrink-0 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
              isScrollMode
                ? 'bg-blue-500 text-white hover:bg-blue-400'
                : 'bg-white/12 text-white hover:bg-white/20'
            }`}
          >
            {isScrollMode ? 'Select Area' : 'Done Selecting'}
          </button>
        </div>
      )}

      {/* Document Viewport (Smooth Native Scroll + Optional Desktop Mouse Pan in Scroll Mode) */}
      <div
        ref={viewportRef}
        onMouseDown={handleViewportMouseDown}
        onMouseMove={handleViewportMouseMove}
        onMouseUp={stopViewportPan}
        onMouseLeave={stopViewportPan}
        className={`relative min-h-0 flex-1 overflow-auto bg-[#06070b] p-4 sm:p-6 ${
          docKind !== 'none' && isScrollMode
            ? isMousePanning
              ? 'cursor-grabbing select-none'
              : 'cursor-grab'
            : ''
        }`}
      >
        {docKind === 'none' ? (
          <div className="mx-auto flex h-full max-w-lg flex-col items-center justify-center py-6 text-center">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-3xl">
              Open a page, and CONAN will teach it to you.
            </h2>

            <ol className="mt-5 grid w-full grid-cols-1 gap-2 text-left sm:grid-cols-3">
              <li className="rounded-xl border border-white/10 bg-[#0c0f16] p-3">
                <p className="text-xs font-semibold text-blue-300">Step 1</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-200">
                  Choose a PDF or take a photo of any page.
                </p>
              </li>
              <li className="rounded-xl border border-white/10 bg-[#0c0f16] p-3">
                <p className="text-xs font-semibold text-blue-300">Step 2</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-200">
                  Draw a box around the part you want help with.
                </p>
              </li>
              <li className="rounded-xl border border-white/10 bg-[#0c0f16] p-3">
                <p className="text-xs font-semibold text-blue-300">Step 3</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-200">
                  Tap <span className="font-semibold text-white">Teach Me</span> and listen.
                </p>
              </li>
            </ol>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-blue-500 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-400 whitespace-nowrap"
              >
                <FileUp className="h-4 w-4" aria-hidden="true" />
                <span>Choose PDF</span>
              </button>
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-5 py-3 text-sm font-medium text-white transition-colors hover:border-white/30 hover:bg-white/[0.1] whitespace-nowrap"
              >
                <ImageIcon className="h-4 w-4 text-blue-300" aria-hidden="true" />
                <span>Choose Photo</span>
              </button>
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-5 py-3 text-sm font-medium text-white transition-colors hover:border-white/30 hover:bg-white/[0.1] whitespace-nowrap"
              >
                <Camera className="h-4 w-4 text-blue-300" aria-hidden="true" />
                <span>Take Photo</span>
              </button>
            </div>

            <div className="mt-8 w-full border-t border-white/10 pt-5">
              <p className="text-xs font-medium text-slate-300">
                Or try a ready-made example right now:
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {SAMPLE_STUDY_SHEETS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleOpenSample(sample)}
                    className="min-h-[56px] rounded-xl border border-white/10 bg-[#0d1017] px-3.5 py-3 text-left transition-colors hover:border-blue-400/50 hover:bg-[#111622]"
                  >
                    <p className="text-sm font-semibold text-white">{sample.label}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-400">{sample.subject}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : docKind === 'pdf' && pdfDoc ? (
          <div className="flex min-h-full flex-col items-center gap-6 pb-8">
            {pageNumbers.map((pNum) => (
              <PdfScrollPage
                key={`${docName}-${pNum}`}
                pdfDoc={pdfDoc}
                pageNum={pNum}
                totalPages={totalPages}
                zoom={zoom}
                estimatedWidth={pdfBaseSize.width}
                estimatedHeight={pdfBaseSize.height}
                viewportRef={viewportRef}
                viewerMode={viewerMode}
                isSelectedPage={selectionPageNumber === pNum}
                annotations={annotations}
                draftAnn={draftAnn}
                selectedTextIndices={selectedTextIndices}
                textBoxes={pageTextMap[pNum]?.textBoxes ?? []}
                onRegisterPageEl={handleRegisterPageEl}
                onRegisterCanvas={handleRegisterCanvas}
                onPageMetaReady={handlePageMetaReady}
                onPageVisible={handlePageVisible}
                onOverlayPointerDown={handleOverlayPointerDown}
                onOverlayPointerMove={handleOverlayPointerMove}
                onOverlayPointerUp={handleOverlayPointerUp}
                onToggleTextBox={handleToggleTextBox}
                renderShapeSvg={renderShapeSvg}
              />
            ))}
          </div>
        ) : (
          <div className="flex min-h-full items-start justify-center pb-8">
            <div className="relative inline-block shadow-[0_18px_50px_rgba(0,0,0,0.6)]">
              {docKind === 'image' ? (
                <img
                  ref={imageElRef}
                  src={imageUrl}
                  alt={docName || 'Uploaded study page'}
                  draggable={false}
                  style={{
                    width: `${Math.round(680 * zoom)}px`,
                    maxWidth: 'none',
                  }}
                  className="block rounded-md border border-white/15 bg-white select-none"
                />
              ) : (
                <canvas
                  ref={sampleCanvasRef}
                  style={{ width: `${Math.round(680 * zoom)}px`, height: 'auto' }}
                  className="block rounded-md border border-white/15 bg-white select-none"
                />
              )}

              {/* Interactive Annotation & Text Selection Layer — pointer-events-none in Scroll mode! */}
              <div
                onPointerDown={(e) => handleOverlayPointerDown(1, e)}
                onPointerMove={(e) => handleOverlayPointerMove(1, e)}
                onPointerUp={(e) => handleOverlayPointerUp(1, e)}
                onPointerCancel={(e) => handleOverlayPointerUp(1, e)}
                className={`absolute inset-0 z-10 ${
                  isScrollMode
                    ? 'pointer-events-none'
                    : viewerMode === 'text'
                      ? 'cursor-text'
                      : 'cursor-crosshair touch-none'
                }`}
              >
                <svg
                  viewBox="0 0 1000 1000"
                  preserveAspectRatio="none"
                  className="pointer-events-none h-full w-full"
                >
                  {annotations.map((ann) => renderShapeSvg(ann, false))}
                  {draftAnn && renderShapeSvg(draftAnn, true)}
                </svg>

                {!isScrollMode && viewerMode === 'text' && (pageTextMap[1]?.textBoxes.length ?? 0) > 0 && (
                  <div className="absolute inset-0">
                    {(pageTextMap[1]?.textBoxes ?? []).map((box, idx) => {
                      const selected = selectedTextIndices.includes(idx);
                      return (
                        <button
                          key={`1-${idx}-${box.x.toFixed(3)}`}
                          type="button"
                          onClick={() => handleToggleTextBox(1, idx)}
                          title={box.str}
                          style={{
                            left: `${box.x * 100}%`,
                            top: `${box.y * 100}%`,
                            width: `${box.w * 100}%`,
                            height: `${box.h * 100}%`,
                          }}
                          className={`absolute rounded-sm transition-colors ${
                            selected
                              ? 'bg-blue-500/35 ring-1 ring-blue-400'
                              : 'bg-transparent hover:bg-blue-400/18'
                          }`}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {isLoadingDoc && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/55">
            <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#0b0e16] px-4 py-2 text-xs text-slate-200">
              <Loader2 className="h-4 w-4 animate-spin text-blue-400" aria-hidden="true" />
              <span>Opening document…</span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Action Bar: Page Navigation + Select Toggle + Prominent TEACH ME CTA */}
      {docKind !== 'none' && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0b0d13] px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2 text-xs text-slate-400">
            {docKind === 'pdf' && totalPages > 1 ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => scrollToPdfPage(pageNumber - 1)}
                  disabled={pageNumber <= 1}
                  aria-label="Previous page"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-200 hover:bg-white/[0.06] disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="px-1.5 font-mono text-xs text-slate-200 tabular-nums whitespace-nowrap">
                  {pageNumber} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => scrollToPdfPage(pageNumber + 1)}
                  disabled={pageNumber >= totalPages}
                  aria-label="Next page"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-200 hover:bg-white/[0.06] disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <span className="max-w-[160px] truncate text-slate-300">{docName}</span>
            )}
            <span aria-hidden="true" className="hidden text-slate-600 sm:inline">
              ·
            </span>
            <span className="hidden text-slate-400 sm:inline whitespace-nowrap">
              {hasSelection
                ? totalPages > 1
                  ? `Selected on Page ${selectionPageNumber}`
                  : 'Region selected'
                : isScrollMode
                  ? 'Scroll freely, then select'
                  : 'Drag to select region'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isScrollMode && !hasSelection && (
              <button
                type="button"
                onClick={() => selectToolMode(lastSelectionTool)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-blue-400/40 bg-blue-500/12 px-3.5 py-2 text-xs font-semibold text-blue-200 transition-colors hover:bg-blue-500/20 whitespace-nowrap"
              >
                <MousePointerClick className="h-4 w-4 text-blue-400" aria-hidden="true" />
                <span>Select Area</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleTriggerTeachMe}
              disabled={isTeaching || isLoadingDoc}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-blue-500 px-5 py-2 text-xs font-semibold tracking-wide text-white transition-colors hover:bg-blue-400 disabled:opacity-50 whitespace-nowrap"
            >
              {isTeaching ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Analyzing…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>{hasSelection ? 'TEACH ME (Selection)' : `TEACH ME (Page ${pageNumber})`}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
