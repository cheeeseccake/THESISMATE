import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, Plus } from 'lucide-react';
import type {
  Chapter,
  CitationReference,
  ConsistencyCheck,
  DefenseSession,
  EvaluationSnapshot,
  FormatProfile,
  ImprovementTask,
  ModuleId,
  ResearchProject,
  SystemProfile,
} from '../types';
import { EmptyState, PrimaryButton, SecondaryButton, SectionHeader, StatusText, getSeverityTone } from './ui/Primitives';

export function DashboardModule({
  project,
  projects,
  chapters,
  systemProfiles,
  formatProfiles,
  consistencyChecks,
  evaluations,
  tasks,
  references,
  defenseSessions,
  onNavigate,
}: {
  project: ResearchProject | null;
  projects: ResearchProject[];
  chapters: Chapter[];
  systemProfiles: SystemProfile[];
  formatProfiles: FormatProfile[];
  consistencyChecks: ConsistencyCheck[];
  evaluations: EvaluationSnapshot[];
  tasks: ImprovementTask[];
  references: CitationReference[];
  defenseSessions: DefenseSession[];
  onNavigate: (id: ModuleId) => void;
}) {
  if (!project) {
    return (
      <div>
        <SectionHeader
          title="Dashboard"
          description="Create your first research project to begin writing chapters, verifying source code, and preparing for thesis defense."
        />
        <EmptyState
          title="No research project selected"
          description="Projects keep your chapters, ZIP code analysis, PDF formatting profiles, citations, and AI defense sessions cleanly isolated."
          action={
            <PrimaryButton onClick={() => onNavigate('projects')}>
              <Plus className="w-4 h-4" />
              Create research project
            </PrimaryButton>
          }
        />
      </div>
    );
  }

  const totalWords = chapters.reduce((sum, c) => sum + (c.wordCount || 0), 0);
  const targetWords = project.targetWordCount || 15000;
  const wordPct = Math.min(100, Math.round((totalWords / Math.max(targetWords, 1)) * 100));
  const openTasks = tasks.filter((t) => t.status !== 'Resolved' && t.status !== 'Verified');
  const criticalTasks = openTasks.filter((t) => t.severity === 'Critical' || t.severity === 'High');
  const latestEval = evaluations[0] ?? null;
  const latestSystem = systemProfiles[0] ?? null;
  const latestFormat = formatProfiles[0] ?? null;
  const latestConsistency = consistencyChecks[0] ?? null;

  const chartData = chapters
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((c) => ({
      name: c.code,
      words: c.wordCount || 0,
    }));

  return (
    <div className="space-y-6">
      <SectionHeader
        title={project.title}
        description={`${project.researchType} · ${project.degreeProgram || 'Program not set'} · ${project.institution || 'Institution not set'} · ${project.status}`}
        actions={
          <>
            <SecondaryButton onClick={() => onNavigate('zip-analyzer')}>Analyze ZIP</SecondaryButton>
            <PrimaryButton onClick={() => onNavigate('editor')}>Open Editor</PrimaryButton>
          </>
        }
      />

      {/* Single-elevation 4-column metric strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-white p-5">
          <div className="text-xs text-slate-500">Manuscript words</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-slate-900 tabular-nums">{totalWords.toLocaleString()}</span>
            <span className="text-xs text-slate-500 tabular-nums">/ {targetWords.toLocaleString()} ({wordPct}%)</span>
          </div>
          <div className="mt-3 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${wordPct}%` }} />
          </div>
        </div>

        <div className="bg-white p-5">
          <div className="text-xs text-slate-500">Latest evaluation</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-slate-900 tabular-nums">
              {latestEval ? `${latestEval.overallScore}` : '—'}
            </span>
            <span className="text-xs text-slate-500">{latestEval ? 'of 100 (evidence-based)' : 'Not yet evaluated'}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('evaluation')}
            className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
          >
            {latestEval ? 'Inspect score breakdown' : 'Run evaluation'}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white p-5">
          <div className="text-xs text-slate-500">Open improvements</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-slate-900 tabular-nums">{openTasks.length}</span>
            <span className={`text-xs ${criticalTasks.length > 0 ? 'text-rose-700 font-medium' : 'text-slate-500'} tabular-nums`}>
              {criticalTasks.length} high/critical
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tracker')}
            className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
          >
            Manage tracker
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white p-5">
          <div className="text-xs text-slate-500">Evidence & assets</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-slate-900 tabular-nums">{references.length}</span>
            <span className="text-xs text-slate-500 tabular-nums">
              citations · {defenseSessions.length} defense runs
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('citations')}
            className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
          >
            Open references
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main two-column workspace overview */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Word count by chapter</h2>
              <p className="text-xs text-slate-500 mt-0.5">{chapters.length} chapters in active manuscript · {projects.length} total projects</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('editor')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer whitespace-nowrap"
            >
              Edit chapters
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 12 }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                  formatter={(value) => [`${Number(value).toLocaleString()} words`, 'Count']}
                />
                <Bar dataKey="words" fill="#4f46e5" radius={[4, 4, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <h2 className="text-sm font-semibold text-slate-900">Verification readiness</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Actual inputs attached to this project</p>

          <div className="divide-y divide-slate-100 flex-1">
            <button
              type="button"
              onClick={() => onNavigate('zip-analyzer')}
              className="w-full py-3 flex items-center justify-between text-left hover:bg-slate-50/70 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
            >
              <div className="min-w-0 pr-3">
                <div className="text-sm font-medium text-slate-900">ZIP System Profile</div>
                <div className="text-xs text-slate-500 truncate">
                  {latestSystem ? `${latestSystem.archiveName} · ${latestSystem.fileCount} files` : 'Upload project ZIP to verify code claims'}
                </div>
              </div>
              <StatusText label={latestSystem ? 'Verified' : 'Pending'} tone={latestSystem ? 'success' : 'warning'} />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('pdf-analyzer')}
              className="w-full py-3 flex items-center justify-between text-left hover:bg-slate-50/70 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
            >
              <div className="min-w-0 pr-3">
                <div className="text-sm font-medium text-slate-900">PDF Formatting Guide</div>
                <div className="text-xs text-slate-500 truncate">
                  {latestFormat ? latestFormat.sourceFileName : 'Upload official guide PDF (OCR supported)'}
                </div>
              </div>
              <StatusText label={latestFormat ? 'Verified' : 'Pending'} tone={latestFormat ? 'success' : 'warning'} />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('consistency')}
              className="w-full py-3 flex items-center justify-between text-left hover:bg-slate-50/70 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
            >
              <div className="min-w-0 pr-3">
                <div className="text-sm font-medium text-slate-900">Consistency Check</div>
                <div className="text-xs text-slate-500 truncate">
                  {latestConsistency ? `${latestConsistency.findings.length} findings logged` : 'Compare Chapters 1–5 against code'}
                </div>
              </div>
              <StatusText label={latestConsistency ? 'Run' : 'Not Run'} tone={latestConsistency ? 'accent' : 'neutral'} />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('defense-simulator')}
              className="w-full py-3 flex items-center justify-between text-left hover:bg-slate-50/70 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
            >
              <div className="min-w-0 pr-3">
                <div className="text-sm font-medium text-slate-900">Defense Practice</div>
                <div className="text-xs text-slate-500 truncate">
                  {defenseSessions.length > 0 ? `${defenseSessions.length} session(s) recorded` : 'Start panelist Q&A simulation'}
                </div>
              </div>
              <StatusText label={defenseSessions.length > 0 ? 'Active' : 'Ready'} tone="accent" />
            </button>
          </div>
        </div>
      </div>

      {/* Recent improvement items table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Open improvement tasks</h2>
          <button
            type="button"
            onClick={() => onNavigate('tracker')}
            className="text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
          >
            View all ({tasks.length})
          </button>
        </div>
        {openTasks.length === 0 ? (
          <div className="px-6 py-8 text-sm text-slate-500">
            No open improvement tasks. Run the Consistency Checker or PDF Format Analyzer to generate tracked items, or add tasks manually.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-6 py-2.5">Task</th>
                  <th className="px-4 py-2.5">Chapter</th>
                  <th className="px-4 py-2.5">Severity</th>
                  <th className="px-6 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {openTasks.slice(0, 6).map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/60">
                    <td className="px-6 py-3 font-medium text-slate-900">{t.title}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{t.chapter}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusText label={t.severity} tone={getSeverityTone(t.severity)} />
                    </td>
                    <td className="px-6 py-3 text-right whitespace-nowrap text-xs text-slate-600">{t.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
