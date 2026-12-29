import { useState } from 'react';
import { GitCompareArrows, Plus } from 'lucide-react';
import { apiPostJson } from '../lib/api';
import { createSubDoc, formatTimestamp } from '../lib/firestoreService';
import type {
  Chapter,
  CitationReference,
  ConsistencyCheck,
  ConsistencyFinding,
  ResearchProject,
  SystemProfile,
} from '../types';
import { Banner, EmptyState, PrimaryButton, SectionHeader, StatusText, getSeverityTone } from './ui/Primitives';

export function ConsistencyCheckerModule({
  project,
  chapters,
  systemProfiles,
  references,
  consistencyChecks,
  onRefresh,
}: {
  project: ResearchProject | null;
  chapters: Chapter[];
  systemProfiles: SystemProfile[];
  references: CitationReference[];
  consistencyChecks: ConsistencyCheck[];
  onRefresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  if (!project) {
    return (
      <EmptyState
        title="Select a project to run consistency checks"
        description="Compare Chapters 1–5 against your verified ZIP System Profile, objectives, and reference list."
      />
    );
  }

  const latest = consistencyChecks[0] ?? null;
  const sysProfile = systemProfiles[0] ?? null;

  async function handleRunCheck(): Promise<void> {
    if (!project) return;
    setBusy(true);
    setError('');
    setNotice('');

    try {
      const systemSummary = sysProfile
        ? JSON.stringify({
            archive: sysProfile.archiveName,
            frameworks: sysProfile.frameworks,
            databaseTables: (sysProfile.databaseTables ?? []).slice(0, 40),
            apiEndpoints: (sysProfile.apiEndpoints ?? []).slice(0, 40),
            features: (sysProfile.features ?? []).slice(0, 50),
            authSummary: sysProfile.authSummary,
          })
        : undefined;

      const refsSummary = references
        .slice(0, 60)
        .map((r) => `${r.authors} (${r.year}). ${r.title}`)
        .join('\n');

      const res = await apiPostJson<{
        summary: string;
        chapterScores: { chapter: string; alignmentNote: string; issueCount: number; status: string }[];
        findings: ConsistencyFinding[];
      }>('/api/ai/consistency', {
        projectTitle: project.title,
        objectives: project.objectives || project.problemStatement || '',
        chapters: chapters
          .slice()
          .sort((a, b) => a.order - b.order)
          .map((c) => ({
            code: c.code,
            title: c.title,
            plainText: (c.plainText || '').slice(0, 7500),
          })),
        systemProfileSummary: systemSummary,
        referencesSummary: refsSummary,
      });

      await createSubDoc(project.id, 'consistencyChecks', 'chk', {
        summary: String(res.summary || '').slice(0, 5800),
        chapterScores: (res.chapterScores ?? []).slice(0, 12),
        findings: (res.findings ?? []).slice(0, 150),
      });

      setNotice(`Consistency check complete: ${(res.findings ?? []).length} findings documented. Original manuscript untouched.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Consistency check failed.');
    } finally {
      setBusy(false);
    }
  }

  async function addFindingToTracker(f: ConsistencyFinding): Promise<void> {
    if (!project) return;
    try {
      const sev = ['Low', 'Medium', 'High', 'Critical'].includes(f.severity) ? f.severity : 'Medium';
      await createSubDoc(project.id, 'tasks', 'task', {
        title: `${f.category}: ${f.explanation.slice(0, 120)}`,
        description: `${f.explanation}\n\nRecommended correction: ${f.recommendedCorrection}`.slice(0, 3800),
        chapter: f.chapter.slice(0, 100),
        category: f.category.slice(0, 80),
        severity: sev,
        status: 'Pending',
        sourceModule: 'Consistency Checker',
        evidence: f.evidence.slice(0, 1900),
      });
      setNotice('Finding added to Improvement Tracker.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to track finding.');
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Manuscript & System Consistency Checker"
        description="Validates Chapters 1 through 5 against objectives, actual ZIP source code, database schemas, and references. Never modifies your manuscript automatically."
        actions={
          <PrimaryButton onClick={handleRunCheck} disabled={busy}>
            <GitCompareArrows className="w-4 h-4" />
            {busy ? 'Auditing chapters...' : 'Run consistency audit'}
          </PrimaryButton>
        }
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <Banner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      {!sysProfile && (
        <Banner
          tone="info"
          message="No ZIP System Knowledge Profile is attached yet. Code-level technical claims will be marked Unverified until you upload your project archive in ZIP System Analyzer."
        />
      )}

      {!latest ? (
        <EmptyState
          title="No consistency audit run yet"
          description="Click 'Run consistency audit' to cross-check Chapters 1–5 for unsupported claims, contradictions, missing documentation, and citation gaps."
        />
      ) : (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="text-sm font-semibold text-slate-900">Audit summary</h2>
              <span className="text-xs text-slate-500">{formatTimestamp(latest.createdAt)}</span>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">{latest.summary}</p>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 mt-5 pt-5 border-t border-slate-100">
              {latest.chapterScores.map((cs, i) => (
                <div key={i} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-xs font-semibold text-slate-900">{cs.chapter}</div>
                  <div className="mt-1 flex items-center justify-between">
                    <StatusText label={cs.status} tone={getSeverityTone(cs.status)} />
                    <span className="text-[11px] text-slate-500 tabular-nums">{cs.issueCount} issues</span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1.5 leading-snug">{cs.alignmentNote}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Detailed findings ({latest.findings.length})</h3>
            </div>
            <div className="divide-y divide-slate-100">
              {latest.findings.map((f, idx) => (
                <div key={idx} className="p-6 space-y-2">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-2 text-xs">
                      <StatusText label={f.severity} tone={getSeverityTone(f.severity)} />
                      <span className="text-slate-300">·</span>
                      <span className="font-medium text-slate-900">{f.chapter}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-600">{f.category}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => addFindingToTracker(f)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add to tracker
                    </button>
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed">{f.explanation}</p>
                  <div className="text-xs text-slate-600"><strong>Evidence:</strong> {f.evidence}</div>
                  <div className="text-xs text-indigo-700"><strong>Recommended correction:</strong> {f.recommendedCorrection}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
