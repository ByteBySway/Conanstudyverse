import type { ConanAttachment } from '../../types/conan';
import {
  formatFileSize,
  optimizeImageAttachment,
  processStudyAttachmentFile,
} from '../imageUploadOptimizer';
import {
  loadPdfFromFile,
  MAX_PDF_FILE_BYTES,
  renderPdfPageToCanvas,
  extractRegionAndContextText,
  type NormalizedRect,
  type PdfTextBox,
} from '../pdfDocumentEngine';

export interface PdfExtractionSummary {
  fileName: string;
  pageCount: number;
  extractedChars: number;
  truncated: boolean;
  text: string;
}

const MAX_CHAT_PDF_CHARS = 18_000;
const MAX_CHAT_PDF_PAGES = 25;

/**
 * Shared DocumentUnderstandingEngine powering both CONAN AI (chat PDF/image/text uploads)
 * and CONAN NEURO (interactive PDF region explanation).
 */
export async function extractTextFromPdfFile(file: File): Promise<PdfExtractionSummary> {
  if (file.size > MAX_PDF_FILE_BYTES) {
    throw new Error('PDF is larger than 25 MB. Please upload a smaller chapter or document PDF.');
  }

  const pdfDoc = await loadPdfFromFile(file);
  const pagesToRead = Math.min(pdfDoc.numPages, MAX_CHAT_PDF_PAGES);
  const sections: string[] = [];
  let totalChars = 0;
  let truncated = pdfDoc.numPages > MAX_CHAT_PDF_PAGES;

  for (let p = 1; p <= pagesToRead; p += 1) {
    const page = await pdfDoc.getPage(p);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ('str' in item && typeof item.str === 'string' ? item.str.trim() : ''))
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (pageText) {
      const block = `[Page ${p}]\n${pageText}`;
      if (totalChars + block.length > MAX_CHAT_PDF_CHARS) {
        const remaining = Math.max(0, MAX_CHAT_PDF_CHARS - totalChars);
        if (remaining > 80) {
          sections.push(block.slice(0, remaining));
          totalChars += remaining;
        }
        truncated = true;
        break;
      }
      sections.push(block);
      totalChars += block.length;
    }
  }

  const combined = sections.join('\n\n').trim();
  if (!combined) {
    throw new Error(
      'This PDF appears to contain scanned images only (no selectable text). Upload a screenshot/photo of the page or open it in Document Mode to crop a question.',
    );
  }

  return {
    fileName: (file.name || 'document.pdf').slice(0, 120),
    pageCount: pdfDoc.numPages,
    extractedChars: combined.length,
    truncated,
    text: combined,
  };
}

export async function processDocumentOrMediaAttachment(file: File): Promise<ConanAttachment> {
  const isPdf =
    file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');

  if (isPdf) {
    const summary = await extractTextFromPdfFile(file);
    const header = [
      `PDF Document: ${summary.fileName} (${summary.pageCount} page${summary.pageCount === 1 ? '' : 's'})`,
      summary.truncated
        ? `Note: Showing the first ${summary.extractedChars.toLocaleString()} characters for focused analysis.`
        : '',
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      kind: 'text',
      name: summary.fileName,
      mimeType: 'application/pdf',
      data: `${header}\n\n${summary.text}`,
      sizeBytes: file.size,
    };
  }

  return processStudyAttachmentFile(file);
}

export const DocumentUnderstandingEngine = {
  processAttachment: processDocumentOrMediaAttachment,
  optimizeImage: optimizeImageAttachment,
  extractPdfText: extractTextFromPdfFile,
  loadPdf: loadPdfFromFile,
  renderPdfPage: renderPdfPageToCanvas,
  extractRegionText: extractRegionAndContextText,
  formatFileSize,
} as const;

export type { NormalizedRect, PdfTextBox };
