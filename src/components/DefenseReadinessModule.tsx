import { CheckCircle2, CircleAlert } from 'lucide-react';
import type {
  Chapter,
  CitationReference,
  ConsistencyCheck,
  DefenseSession,
  FormatProfile,
  ImprovementTask,
  ModuleId,
  ResearchProject,
  SystemProfile,
} from '../types';
import { EmptyState, PrimaryButton, SectionHeader, StatusText } from './ui/Primitives';

export function DefenseReadinessModule({
  project,
  chapters,
  systemProfiles,
  formatProfiles,
  consistencyChecks,
  tasks,
  references,
  defenseSessions,
  onNavigate,
}: {
  project: ResearchProject | null;
  chapters: Chapter[];
  systemProfiles: SystemProfile[];
  formatProfiles: FormatProfile[];
  consistencyChecks: ConsistencyCheck[];
  tasks: ImprovementTask[];
  references: CitationReference[];
  defenseSessions: DefenseSession[];
  onNavigate: (id: ModuleId) => void;
}) {
  if (!project) {
    return (
      <EmptyState
        title="Select a project to inspect defense readiness"
        description="Review verified preparation milestones across manuscript completeness, code alignment, formatting compliance, and mock defense practice."
      />
    );
  }

  const totalWords = chapters.reduce((s, c) => s + (c.wordCount || 0), 0);
  const completedChapters = chapters.filter((c) => c.status === 'Approved' || (c.wordCount || 0) >= 300).length;
  const openCritical = tasks.filter(
    (t) => t.status !== 'Resolved' && t.status !== 'Verified' && (t.severity === 'Critical' || t.severity === 'High'),
  ).length;
  const resolvedTasks = tasks.filter((t) => t.status === 'Resolved' || t.status === 'Verified').length;

  const checklist: { label: string; detail: string; ready: boolean; action: ModuleId; cta: string }[] = [
    {
      label: 'All 5 thesis chapters drafted',
      detail: `${completedChapters} of ${chapters.length} chapters have substantive content (${totalWords.toLocaleString()} total words).`,
      ready: chapters.length >= 5 && completedChapters >= 5,
      action: 'editor',
      cta: 'Open editor',
    },
    {
      label: 'ZIP System Knowledge Profile verified',
      detail: systemProfiles.length > 0 ? `${systemProfiles[0].archiveName} inspected (${systemProfiles[0].fileCount} files).` : 'No project source ZIP uploaded yet.',
      ready: systemProfiles.length > 0,
      action: 'zip-analyzer',
      cta: 'Analyze ZIP',
    },
    {
      label: 'Official PDF Formatting Guide analyzed',
      detail: formatProfiles.length > 0 ? `${formatProfiles[0].sourceFileName} processed.` : 'Upload your university formatting guide PDF.',
      ready: formatProfiles.length > 0,
      action: 'pdf-analyzer',
      cta: 'Analyze PDF',
    },
    {
      label: 'Consistency Checker completed',
      detail: consistencyChecks.length > 0 ? `Latest audit logged ${consistencyChecks[0].findings.length} finding(s).` : 'Run a Chapter 1–5 consistency audit.',
      ready: consistencyChecks.length > 0,
      action: 'consistency',
      cta: 'Run audit',
    },
    {
      label: 'High and critical improvement tasks cleared',
      detail: openCritical === 0 ? `${resolvedTasks} task(s) resolved/verified; 0 critical open.` : `${openCritical} high or critical task(s) still open.`,
      ready: openCritical === 0,
      action: 'tracker',
      cta: 'Open tracker',
    },
    {
      label: 'References & citation list populated',
      detail: `${references.length} verified citation(s) formatted in ${project.citationStyle}.`,
      ready: references.length >= 5,
      action: 'citations',
      cta: 'Manage citations',
    },
    {
      label: 'AI Defense Simulator practice sessions completed',
      detail: defenseSessions.length > 0 ? `${defenseSessions.length} session(s) practiced.` : 'Practice answering panelist questions before defense day.',
      ready: defenseSessions.length >= 1,
      action: 'defense-simulator',
      cta: 'Start simulator',
    },
  ];

  const metCount = checklist.filter((c) => c.ready).length;
  const pct = Math.round((metCount / checklist.length) * 100);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Defense Readiness"
        description="Evidence-based preparation checklist reflecting completed project artifacts. This checklist measures preparation completeness, not predicted panel results."
        actions={<PrimaryButton onClick={() => onNavigate('defense-simulator')}>Launch defense simulator</PrimaryButton>}
      />

      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-500">Preparation milestones met</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-3xl font-semibold text-slate-900 tabular-nums">{metCount} / {checklist.length}</span>
              <span className="text-sm text-slate-500 tabular-nums">({pct}% complete)</span>
            </div>
          </div>
          <div className="w-full sm:w-64 h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-indigo-600 rounded-full transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {checklist.map((item) => (
          <div key={item.label} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              {item.ready ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <CircleAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="text-sm font-medium text-slate-900">{item.label}</div>
                <div className="text-xs text-slate-600 mt-0.5">{item.detail}</div>
              </div>
            </div>
            <div className="flex items-center gap-4 shrink-0 pl-8 sm:pl-0">
              <StatusText label={item.ready ? 'Ready' : 'Needs action'} tone={item.ready ? 'success' : 'warning'} />
              <button
                type="button"
                onClick={() => onNavigate(item.action)}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer whitespace-nowrap"
              >
                {item.cta}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
