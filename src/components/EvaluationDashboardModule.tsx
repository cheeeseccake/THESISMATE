import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { apiPostJson } from '../lib/api';
import { createSubDoc, formatTimestamp } from '../lib/firestoreService';
import type {
  Chapter,
  CitationReference,
  ConsistencyCheck,
  EvaluationDimension,
  EvaluationSnapshot,
  FormatProfile,
  ImprovementTask,
  ResearchProject,
  SystemProfile,
} from '../types';
import { Banner, EmptyState, PrimaryButton, SectionHeader } from './ui/Primitives';

export function EvaluationDashboardModule({
  project,
  chapters,
  systemProfiles,
  formatProfiles,
  consistencyChecks,
  evaluations,
  tasks,
  references,
  onRefresh,
}: {
  project: ResearchProject | null;
  chapters: Chapter[];
  systemProfiles: SystemProfile[];
  formatProfiles: FormatProfile[];
  consistencyChecks: ConsistencyCheck[];
  evaluations: EvaluationSnapshot[];
  tasks: ImprovementTask[];
  references: CitationReference[];
  onRefresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  if (!project) {
    return (
      <EmptyState
        title="Select a project to view evaluations"
        description="Run an evidence-based 10-dimension manuscript evaluation grounded strictly in your actual chapters, code profile, PDF rules, and citations."
      />
    );
  }

  const latest = evaluations[0] ?? null;

  async function handleEvaluate(): Promise<void> {
    if (!project) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const resolvedCount = tasks.filter((t) => t.status === 'Resolved' || t.status === 'Verified').length;
      const openCritical = tasks.filter(
        (t) => t.status !== 'Resolved' && t.status !== 'Verified' && (t.severity === 'Critical' || t.severity === 'High'),
      ).length;

      const res = await apiPostJson<{
        overallScore: number;
        evidenceSummary: string;
        scores: EvaluationDimension[];
      }>('/api/ai/evaluate', {
        projectTitle: project.title,
        wordCounts: chapters
          .slice()
          .sort((a, b) => a.order - b.order)
          .map((c) => ({
            code: c.code,
            title: c.title,
            wordCount: c.wordCount || 0,
            excerpt: (c.plainText || '').slice(0, 1800),
          })),
        hasSystemProfile: systemProfiles.length > 0,
        hasFormatProfile: formatProfiles.length > 0,
        referenceCount: references.length,
        resolvedTaskCount: resolvedCount,
        openCriticalCount: openCritical,
        consistencySummary: consistencyChecks[0]?.summary,
        formatSummary: formatProfiles[0]
          ? `PDF: ${formatProfiles[0].sourceFileName}, discrepancies: ${(formatProfiles[0].discrepancies ?? []).length}`
          : undefined,
        systemSummary: systemProfiles[0]
          ? `ZIP: ${systemProfiles[0].archiveName}, files: ${systemProfiles[0].fileCount}, features: ${(systemProfiles[0].features ?? []).length}`
          : undefined,
      });

      await createSubDoc(project.id, 'evaluations', 'eval', {
        overallScore: Math.max(0, Math.min(100, Math.round(res.overallScore))),
        scores: (res.scores ?? []).slice(0, 15),
        evidenceSummary: String(res.evidenceSummary || '').slice(0, 5800),
      });

      setNotice('Evaluation snapshot saved with calculation rationale and supporting evidence.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setBusy(false);
    }
  }

  const trendData = evaluations
    .slice()
    .reverse()
    .map((e, i) => ({
      run: `Run ${i + 1}`,
      score: e.overallScore,
    }));

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Manuscript Evaluation Dashboard"
        description="Scores ten academic and technical dimensions strictly from attached evidence. Explains how every score is calculated and does not predict defense outcomes."
        actions={
          <PrimaryButton onClick={handleEvaluate} disabled={busy}>
            <BarChart3 className="w-4 h-4" />
            {busy ? 'Evaluating evidence...' : 'Run new evaluation'}
          </PrimaryButton>
        }
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <Banner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      {!latest ? (
        <EmptyState
          title="No evaluation snapshots yet"
          description="Click 'Run new evaluation' to assess Technical Accuracy, System Alignment, Chapter Consistency, Structure, Writing Quality, Research Alignment, Evidence, Citations, Formatting, and Defense Readiness."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <div className="text-xs font-medium text-slate-500">Overall evidence-based score</div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-5xl font-semibold text-slate-900 tabular-nums">{latest.overallScore}</span>
                  <span className="text-sm text-slate-500">/ 100</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">Evaluated {formatTimestamp(latest.createdAt)}</p>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed mt-5 pt-4 border-t border-slate-100">
                {latest.evidenceSummary}
              </p>
            </div>

            <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="text-sm font-semibold text-slate-900 mb-4">10-dimension score distribution</h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={latest.scores} layout="vertical" margin={{ top: 0, right: 16, left: 10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 11 }} />
                    <YAxis type="category" dataKey="dimension" width={150} tick={{ fill: '#334155', fontSize: 11 }} />
                    <Tooltip formatter={(v) => [`${v}/100`, 'Score']} contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
                    <Bar dataKey="score" fill="#4f46e5" radius={[0, 4, 4, 0]} barSize={14} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {trendData.length > 1 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="text-sm font-semibold text-slate-900 mb-3">Progress over time</h2>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="run" tick={{ fill: '#64748b', fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 12 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="score" stroke="#7c3aed" strokeWidth={2} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Evidence breakdown table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">How every score was calculated</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                    <th className="px-6 py-2.5">Dimension</th>
                    <th className="px-4 py-2.5 text-right">Score</th>
                    <th className="px-4 py-2.5">Calculation basis & evidence</th>
                    <th className="px-6 py-2.5">Priority action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {latest.scores.map((s) => (
                    <tr key={s.dimension} className="align-top">
                      <td className="px-6 py-3.5 font-medium text-slate-900 whitespace-nowrap">{s.dimension}</td>
                      <td className="px-4 py-3.5 text-right font-semibold text-indigo-700 tabular-nums">{s.score}</td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 space-y-1">
                        <div>{s.calculationBasis}</div>
                        <div className="text-slate-500">Evidence: {s.supportingEvidence}</div>
                      </td>
                      <td className="px-6 py-3.5 text-xs text-slate-700">{s.priorityAction}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
