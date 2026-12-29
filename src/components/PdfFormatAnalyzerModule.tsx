import { useEffect, useRef, useState } from 'react';
import { FileCheck2, Plus, Trash2, Upload } from 'lucide-react';
import { apiPostFormData, apiPostJson } from '../lib/api';
import { inspectPdfFileInBrowser, type PdfEvidencePayload } from '../lib/pdfClientInspector';
import { createSubDoc, deleteSubDoc, formatTimestamp } from '../lib/firestoreService';
import type { Chapter, FormatDiscrepancy, FormatProfile, ResearchProject } from '../types';
import { Banner, EmptyState, PrimaryButton, SectionHeader, StatusText, getSeverityTone } from './ui/Primitives';

const LARGE_PDF_CLIENT_EXTRACT_BYTES = 2.5 * 1024 * 1024;

export function PdfFormatAnalyzerModule({
  project,
  chapters,
  formatProfiles,
  onRefresh,
}: {
  project: ResearchProject | null;
  chapters: Chapter[];
  formatProfiles: FormatProfile[];
  onRefresh: () => Promise<void>;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [stageText, setStageText] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [livePreview, setLivePreview] = useState<Pick<PdfEvidencePayload, 'pageCount' | 'paperSizeGuess' | 'detectedFonts' | 'isLikelyScanned'> | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedId, setSelectedId] = useState<string>(formatProfiles[0]?.id ?? '');

  useEffect(() => {
    if (!busy) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [busy]);

  if (!project) {
    return (
      <EmptyState
        title="Select a project to analyze PDF formatting guides"
        description="Upload official university formatting guides or sample manuscripts (including scanned PDFs via OCR) to build a verified Formatting Profile."
      />
    );
  }

  const active = formatProfiles.find((f) => f.id === selectedId) ?? formatProfiles[0] ?? null;

  async function analyzeViaCompactEvidence(file: File, manuscriptExcerpt: string) {
    const evidence = await inspectPdfFileInBrowser(file, (stage, pct) => {
      setStageText(stage);
      setUploadPct(pct);
    });
    setLivePreview({
      pageCount: evidence.pageCount,
      paperSizeGuess: evidence.paperSizeGuess,
      detectedFonts: evidence.detectedFonts,
      isLikelyScanned: evidence.isLikelyScanned,
    });
    setUploadPct(85);
    setStageText(
      `Extracted ${evidence.pageCount} pages locally (${evidence.pageImages.length} preview image${evidence.pageImages.length === 1 ? '' : 's'}). Analyzing formatting rules...`,
    );

    return apiPostJson<Omit<FormatProfile, 'id' | 'ownerId' | 'projectId'> & { extractedSummary?: string }>(
      '/api/analyze/pdf-evidence',
      {
        ...evidence,
        manuscriptExcerpt,
      },
    );
  }

  async function handleUpload(file: File): Promise<void> {
    if (!project) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Only PDF files are accepted.');
      return;
    }

    setBusy(true);
    setUploadPct(0);
    setLivePreview(null);
    setStageText(`Preparing ${file.name}...`);
    setError('');
    setNotice('');

    try {
      const manuscriptExcerpt = chapters
        .slice(0, 5)
        .map((c) => `${c.code}: ${c.title}\n${(c.plainText || '').slice(0, 2000)}`)
        .join('\n\n');

      let res: Omit<FormatProfile, 'id' | 'ownerId' | 'projectId'> & { extractedSummary?: string };

      if (file.size > LARGE_PDF_CLIENT_EXTRACT_BYTES) {
        res = await analyzeViaCompactEvidence(file, manuscriptExcerpt);
      } else {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('manuscriptExcerpt', manuscriptExcerpt);
        try {
          res = await apiPostFormData<Omit<FormatProfile, 'id' | 'ownerId' | 'projectId'> & { extractedSummary?: string }>(
            '/api/analyze/pdf',
            fd,
            {
              onUploadProgress: (pct, loaded, total) => {
                setUploadPct(pct);
                const lMb = (loaded / (1024 * 1024)).toFixed(1);
                const tMb = (total / (1024 * 1024)).toFixed(1);
                setStageText(`Uploading PDF (${lMb} / ${tMb} MB)...`);
              },
              onUploadComplete: () => {
                setUploadPct(100);
                setStageText('Upload complete — extracting layout rules & running OCR (typically 15–45s for multi-page PDFs)...');
              },
            },
          );
        } catch (uploadErr) {
          const msg = uploadErr instanceof Error ? uploadErr.message : '';
          if (msg.includes('413')) {
            res = await analyzeViaCompactEvidence(file, manuscriptExcerpt);
          } else {
            throw uploadErr;
          }
        }
      }

      setUploadPct(96);
      setStageText('Saving Formatting Profile...');

      const saved = await createSubDoc<FormatProfile>(project.id, 'formatProfiles', 'fmt', {
        sourceFileName: String(res.sourceFileName || file.name).slice(0, 240),
        isScannedOcr: Boolean(res.isScannedOcr),
        paperSize: String(res.paperSize ?? 'Not specified').slice(0, 160),
        margins: String(res.margins ?? 'Not specified').slice(0, 400),
        fontFamily: String(res.fontFamily ?? 'Not specified').slice(0, 200),
        fontSize: String(res.fontSize ?? 'Not specified').slice(0, 160),
        lineSpacing: String(res.lineSpacing ?? 'Not specified').slice(0, 160),
        paragraphSpacing: String(res.paragraphSpacing ?? 'Not specified').slice(0, 240),
        indentation: String(res.indentation ?? 'Not specified').slice(0, 240),
        headingRules: String(res.headingRules ?? 'Not specified').slice(0, 1900),
        chapterTitleRules: String(res.chapterTitleRules ?? 'Not specified').slice(0, 1900),
        pageNumbering: String(res.pageNumbering ?? 'Not specified').slice(0, 950),
        headersFooters: String(res.headersFooters ?? 'Not specified').slice(0, 950),
        captionRules: String(res.captionRules ?? 'Not specified').slice(0, 950),
        citationStyle: String(res.citationStyle ?? 'Not specified').slice(0, 380),
        referenceRules: String(res.referenceRules ?? 'Not specified').slice(0, 1450),
        preliminaryPages: String(res.preliminaryPages ?? 'Not specified').slice(0, 1450),
        appendices: String(res.appendices ?? 'Not specified').slice(0, 1450),
        uncertainRules: (res.uncertainRules ?? []).slice(0, 60),
        discrepancies: (res.discrepancies ?? []).slice(0, 120),
      });

      setSelectedId(saved.id);
      setNotice(`Extracted formatting rules from "${file.name}". Uncertain rules are listed for manual review.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF format analysis failed.');
    } finally {
      setBusy(false);
      setUploadPct(0);
      setStageText('');
      setLivePreview(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function addDiscrepancyToTracker(d: FormatDiscrepancy): Promise<void> {
    if (!project) return;
    try {
      const sev = ['Low', 'Medium', 'High', 'Critical'].includes(d.severity) ? d.severity : 'Medium';
      await createSubDoc(project.id, 'tasks', 'task', {
        title: `Format fix: ${d.location}`.slice(0, 240),
        description: `Actual: ${d.actualFormatting}. Required: ${d.requiredFormatting}. Correction: ${d.suggestedCorrection}`.slice(0, 3800),
        chapter: d.location.slice(0, 100),
        category: 'Formatting',
        severity: sev,
        status: 'Pending',
        sourceModule: 'PDF Format Analyzer',
        evidence: active?.sourceFileName ?? 'Uploaded PDF guide',
      });
      setNotice('Added formatting discrepancy to Improvement Tracker.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add task.');
    }
  }

  const ruleRows: [string, string | undefined][] = active
    ? [
        ['Paper size', active.paperSize],
        ['Margins', active.margins],
        ['Font family', active.fontFamily],
        ['Font size', active.fontSize],
        ['Line spacing', active.lineSpacing],
        ['Paragraph spacing', active.paragraphSpacing],
        ['Indentation', active.indentation],
        ['Heading hierarchy', active.headingRules],
        ['Chapter title format', active.chapterTitleRules],
        ['Page numbering', active.pageNumbering],
        ['Headers and footers', active.headersFooters],
        ['Table & figure captions', active.captionRules],
        ['Citation style', active.citationStyle],
        ['Reference formatting', active.referenceRules],
        ['Preliminary pages', active.preliminaryPages],
        ['Appendices', active.appendices],
      ]
    : [];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="PDF Format Reference Analyzer"
        description="Upload official formatting guides or approved sample manuscripts in PDF format (native or scanned OCR) to extract verified formatting rules."
        actions={
          <>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUpload(f);
              }}
            />
            <PrimaryButton onClick={() => fileRef.current?.click()} disabled={busy}>
              <Upload className="w-4 h-4" />
              {busy ? (uploadPct < 100 ? `Uploading ${uploadPct}%...` : 'Analyzing PDF...') : 'Upload PDF guide'}
            </PrimaryButton>
          </>
        }
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <Banner tone="success" message={notice} onDismiss={() => setNotice('')} />}
      {busy && (
        <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-5 space-y-3 text-sm text-indigo-900">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <FileCheck2 className="w-5 h-5 text-indigo-600 shrink-0" />
              <div className="min-w-0">
                <div className="font-medium">
                  {uploadPct < 100 ? 'Uploading PDF guide' : 'PDF uploaded — AI analysis in progress'}
                </div>
                <div className="text-xs text-indigo-700 mt-0.5 truncate">{stageText}</div>
              </div>
            </div>
            <span className="text-xs font-medium text-indigo-700 tabular-nums shrink-0">
              {uploadPct}% · {elapsedSec}s
            </span>
          </div>
          <div className="w-full h-1.5 bg-indigo-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 transition-all duration-300"
              style={{ width: `${Math.max(4, uploadPct)}%` }}
            />
          </div>
          {livePreview && (
            <div className="pt-2 border-t border-indigo-200/70 flex flex-wrap gap-x-5 gap-y-1 text-xs text-indigo-800 tabular-nums">
              <span><strong>{livePreview.pageCount}</strong> pages</span>
              <span><strong>{livePreview.paperSizeGuess}</strong></span>
              <span><strong>{livePreview.detectedFonts.length}</strong> font styles detected</span>
              <span>{livePreview.isLikelyScanned ? 'Scanned PDF (OCR previews attached)' : 'Native text PDF'}</span>
            </div>
          )}
        </div>
      )}

      {!active ? (
        <EmptyState
          title="No Formatting Profile created yet"
          description="Upload your institution's thesis formatting guide PDF. Only explicitly supported rules are extracted; ambiguous items are flagged for review."
          action={
            <PrimaryButton onClick={() => fileRef.current?.click()} disabled={busy}>
              <Upload className="w-4 h-4" />
              Upload PDF guide
            </PrimaryButton>
          }
        />
      ) : (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">{active.sourceFileName}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {active.isScannedOcr ? 'Scanned PDF processed via OCR' : 'Native text PDF'} · Extracted {formatTimestamp(active.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await deleteSubDoc(project.id, 'formatProfiles', active.id);
                  await onRefresh();
                }}
                className="p-1.5 text-slate-400 hover:text-rose-700 cursor-pointer"
                aria-label="Delete format profile"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {ruleRows.map(([label, val]) => (
                <div key={label} className="px-6 py-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
                  <div className="font-medium text-slate-700">{label}</div>
                  <div className="sm:col-span-2 text-slate-900">{val || 'Not specified in uploaded reference'}</div>
                </div>
              ))}
            </div>
          </div>

          {(active.uncertainRules ?? []).length > 0 && (
            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-amber-900 mb-2">Uncertain or unspecified rules requiring manual review</h3>
              <ul className="list-disc pl-5 text-sm text-amber-900/90 space-y-1">
                {(active.uncertainRules ?? []).map((u, i) => (
                  <li key={i}>{u}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Formatting discrepancies ({(active.discrepancies ?? []).length})</h3>
            </div>
            {(active.discrepancies ?? []).length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                No formatting discrepancies detected against the uploaded PDF excerpt. Re-upload after completing chapters to verify compliance.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                      <th className="px-6 py-2.5">Section / Page</th>
                      <th className="px-4 py-2.5">Actual vs. Required</th>
                      <th className="px-4 py-2.5">Severity</th>
                      <th className="px-6 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(active.discrepancies ?? []).map((d, i) => (
                      <tr key={i}>
                        <td className="px-6 py-3 font-medium text-slate-900">{d.location}</td>
                        <td className="px-4 py-3 text-xs text-slate-600 space-y-0.5">
                          <div><strong>Actual:</strong> {d.actualFormatting}</div>
                          <div><strong>Required:</strong> {d.requiredFormatting}</div>
                          <div className="text-indigo-700">{d.suggestedCorrection}</div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusText label={d.severity} tone={getSeverityTone(d.severity)} />
                        </td>
                        <td className="px-6 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => addDiscrepancyToTracker(d)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Track
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
