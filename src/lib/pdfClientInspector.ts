import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfEvidencePayload {
  sourceFileName: string;
  pageCount: number;
  fileSizeBytes: number;
  paperSizeGuess: string;
  marginEstimates: string;
  detectedFonts: string[];
  isLikelyScanned: boolean;
  extractedText: string;
  pageImages: { pageNumber: number; mimeType: 'image/jpeg'; data: string }[];
}

const MAX_EXTRACTED_TEXT_CHARS = 32000;
const MAX_TOTAL_IMAGE_BASE64_BYTES = 2_000_000; // Stay safely under Vercel's 4.5 MB body cap

function describePaperSize(widthPt: number, heightPt: number): string {
  const wIn = widthPt / 72;
  const hIn = heightPt / 72;
  const wMm = wIn * 25.4;
  const hMm = hIn * 25.4;
  const orientation = wIn > hIn ? 'Landscape' : 'Portrait';
  const minIn = Math.min(wIn, hIn);
  const maxIn = Math.max(wIn, hIn);

  let label = 'Custom';
  if (Math.abs(minIn - 8.5) < 0.15 && Math.abs(maxIn - 11.0) < 0.15) label = 'US Letter';
  else if (Math.abs(minIn - 8.27) < 0.15 && Math.abs(maxIn - 11.69) < 0.15) label = 'A4';
  else if (Math.abs(minIn - 8.5) < 0.15 && Math.abs(maxIn - 14.0) < 0.15) label = 'US Legal';
  else if (Math.abs(minIn - 8.5) < 0.15 && Math.abs(maxIn - 13.0) < 0.15) label = 'Folio (8.5×13 in)';

  return `${label} (${wIn.toFixed(2)} × ${hIn.toFixed(2)} in / ${wMm.toFixed(0)} × ${hMm.toFixed(0)} mm, ${orientation})`;
}

function selectSamplePages(totalPages: number, maxCount: number): number[] {
  if (totalPages <= maxCount) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const picked = new Set<number>();
  // Always include first few pages (cover, guidelines, TOC)
  for (let p = 1; p <= Math.min(4, totalPages) && picked.size < maxCount; p++) {
    picked.add(p);
  }
  // Include last 2 pages (references, appendices)
  for (let p = Math.max(1, totalPages - 1); p <= totalPages && picked.size < maxCount; p++) {
    picked.add(p);
  }
  // Evenly space middle pages
  const remaining = maxCount - picked.size;
  if (remaining > 0) {
    const step = totalPages / (remaining + 1);
    for (let i = 1; i <= remaining; i++) {
      picked.add(Math.min(totalPages, Math.max(1, Math.round(step * i))));
    }
  }
  return Array.from(picked).sort((a, b) => a - b);
}

async function renderPageToJpegBase64(
  pdf: pdfjsLib.PDFDocumentProxy,
  pageNumber: number,
  maxWidth: number,
  quality: number,
): Promise<string | null> {
  const page = await pdf.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = Math.min(1.6, maxWidth / Math.max(1, baseViewport.width));
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport, canvas }).promise;

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  canvas.width = 0;
  canvas.height = 0;
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : null;
}

export async function inspectPdfFileInBrowser(
  file: File,
  onProgress?: (stage: string, percent: number) => void,
): Promise<PdfEvidencePayload> {
  onProgress?.('Opening PDF locally in your browser...', 10);

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;

  if (pageCount === 0) {
    throw new Error('The uploaded PDF appears to have no readable pages.');
  }

  const firstPage = await pdf.getPage(1);
  const firstViewport = firstPage.getViewport({ scale: 1 });
  const paperSizeGuess = describePaperSize(firstViewport.width, firstViewport.height);

  const textPagesToSample = selectSamplePages(pageCount, Math.min(18, pageCount));
  const fontCounts = new Map<string, number>();
  let minLeftPt = Infinity;
  let maxRightPt = 0;
  let minBottomPt = Infinity;
  let maxTopPt = 0;
  let pageWidthRefPt = firstViewport.width;
  let pageHeightRefPt = firstViewport.height;
  let totalSampledChars = 0;
  const textChunks: string[] = [];

  onProgress?.(`Extracting text, fonts & margins from ${textPagesToSample.length} of ${pageCount} pages...`, 35);

  for (let i = 0; i < textPagesToSample.length; i++) {
    const pageNum = textPagesToSample[i];
    const page = await pdf.getPage(pageNum);
    const vp = page.getViewport({ scale: 1 });
    pageWidthRefPt = vp.width;
    pageHeightRefPt = vp.height;

    const textContent = await page.getTextContent();
    const styles = textContent.styles as Record<string, { fontFamily?: string }>;
    let pageText = '';

    for (const item of textContent.items) {
      if (!('str' in item)) continue;
      const str = item.str;
      if (!str || !str.trim()) continue;

      pageText += (pageText ? ' ' : '') + str;
      totalSampledChars += str.trim().length;

      // Track approximate text bounding box margins (PDF coords origin = bottom-left)
      const tx = item.transform?.[4] ?? 0;
      const ty = item.transform?.[5] ?? 0;
      const w = item.width ?? 0;
      const h = Math.abs(item.height || item.transform?.[0] || 0);
      if (tx > 0 && tx < vp.width) minLeftPt = Math.min(minLeftPt, tx);
      if (tx + w > 0 && tx + w <= vp.width + 20) maxRightPt = Math.max(maxRightPt, tx + w);
      if (ty > 0 && ty < vp.height) minBottomPt = Math.min(minBottomPt, ty);
      if (ty + h > 0 && ty + h <= vp.height + 20) maxTopPt = Math.max(maxTopPt, ty + h);

      // Track fonts & approximate point sizes
      const styleMeta = styles?.[item.fontName];
      const family = (styleMeta?.fontFamily || item.fontName || 'unknown').replace(/["']/g, '').trim();
      const sizePt = h > 2 && h < 72 ? Math.round(h * 2) / 2 : 0;
      const key = sizePt ? `${family} (~${sizePt}pt)` : family;
      fontCounts.set(key, (fontCounts.get(key) ?? 0) + 1);
    }

    if (pageText.trim()) {
      textChunks.push(`--- PAGE ${pageNum} ---\n${pageText.slice(0, 2600)}`);
    }
  }

  const avgCharsPerPage = totalSampledChars / Math.max(1, textPagesToSample.length);
  const isLikelyScanned = avgCharsPerPage < 60;

  let marginEstimates = 'Unable to infer text margins (likely scanned image PDF)';
  if (!isLikelyScanned && minLeftPt < Infinity && maxRightPt > 0 && minBottomPt < Infinity && maxTopPt > 0) {
    const leftIn = Math.max(0, minLeftPt / 72);
    const rightIn = Math.max(0, (pageWidthRefPt - maxRightPt) / 72);
    const bottomIn = Math.max(0, minBottomPt / 72);
    const topIn = Math.max(0, (pageHeightRefPt - maxTopPt) / 72);
    marginEstimates = `Inferred outer text bounds — Left: ~${leftIn.toFixed(2)}", Right: ~${rightIn.toFixed(2)}", Top: ~${topIn.toFixed(2)}", Bottom: ~${bottomIn.toFixed(2)}" (note: headers/footers/page numbers may narrow outer edge estimates)`;
  }

  const detectedFonts = Array.from(fontCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([label, count]) => `${label} (${count} spans)`);

  // Render compact JPEG previews so Gemini can visually verify layout (and OCR scanned PDFs)
  const imagePageNumbers = isLikelyScanned
    ? selectSamplePages(pageCount, Math.min(6, pageCount))
    : selectSamplePages(pageCount, Math.min(3, pageCount));

  const pageImages: { pageNumber: number; mimeType: 'image/jpeg'; data: string }[] = [];
  let totalImageBytes = 0;
  const maxWidth = isLikelyScanned ? 1050 : 880;
  const quality = isLikelyScanned ? 0.68 : 0.62;

  onProgress?.(
    isLikelyScanned
      ? `Scanned PDF detected — preparing ${imagePageNumbers.length} OCR page previews...`
      : `Preparing ${imagePageNumbers.length} compact layout preview images...`,
    60,
  );

  for (const pageNum of imagePageNumbers) {
    try {
      const b64 = await renderPageToJpegBase64(pdf, pageNum, maxWidth, quality);
      if (!b64) continue;
      if (totalImageBytes + b64.length > MAX_TOTAL_IMAGE_BASE64_BYTES) {
        if (pageImages.length === 0) {
          // Retry single page at lower resolution so at least one preview fits cleanly
          const smaller = await renderPageToJpegBase64(pdf, pageNum, 700, 0.5);
          if (smaller && smaller.length <= MAX_TOTAL_IMAGE_BASE64_BYTES) {
            pageImages.push({ pageNumber: pageNum, mimeType: 'image/jpeg', data: smaller });
            totalImageBytes += smaller.length;
          }
        }
        break;
      }
      pageImages.push({ pageNumber: pageNum, mimeType: 'image/jpeg', data: b64 });
      totalImageBytes += b64.length;
    } catch {
      // Skip any single page that fails canvas rendering
    }
  }

  onProgress?.('Compact PDF summary ready — sending for AI formatting analysis...', 80);

  return {
    sourceFileName: file.name.slice(0, 240),
    pageCount,
    fileSizeBytes: file.size,
    paperSizeGuess,
    marginEstimates,
    detectedFonts,
    isLikelyScanned,
    extractedText: textChunks.join('\n\n').slice(0, MAX_EXTRACTED_TEXT_CHARS),
    pageImages,
  };
}
