import { useState } from 'react';
import { Download, FileText, Printer } from 'lucide-react';
import { exportManuscriptDocx, exportReportMarkdown, exportTextFile, safeFileName } from '../lib/exports';
import type {
  Chapter,
  CitationReference,
  ConsistencyCheck,
  EvaluationSnapshot,
  FigurePrompt,
  FormatProfile,
  ImprovementTask,
  ResearchProject,
  SystemProfile,
} from '../types';
import { Banner, EmptyState, PrimaryButton, SecondaryButton, SectionHeader } from './ui/Primitives';

export function ReportsExportModule({
  project,
  chapters,
  references,
  evaluations,
  consistencyChecks,
  systemProfiles,
  formatProfiles,
  tasks,
  figurePrompts,
}: {
  project: ResearchProject | null;
  chapters: Chapter[];
  references: CitationReference[];
  evaluations: EvaluationSnapshot[];
  consistencyChecks: ConsistencyCheck[];
  systemProfiles: SystemProfile[];
  formatProfiles: FormatProfile[];
  tasks: ImprovementTask[];
  figurePrompts: FigurePrompt[];
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  if (!project) {
    return (
      <EmptyState
        title="Select a project to generate reports and exports"
        description="Download formatted DOCX manuscripts, printable PDF views, consistency/evaluation reports, and structured project archives."
      />
    );
  }

  async function handleDocx(): Promise<void> {
    if (!project) return;
    setBusy(true);
    setError('');
    try {
      await exportManuscriptDocx(project, chapters, references);
      setNotice('Exported manuscript DOCX file.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'DOCX export failed.');
    } finally {
      setBusy(false);
    }
  }

  function handleJsonArchive(): void {
    if (!project) return;
    const bundle = {
      project,
      chapters,
      references,
      evaluations,
      consistencyChecks,
      systemProfiles,
      formatProfiles,
      tasks,
      figurePrompts,
      exportedAt: new Date().toISOString(),
    };
    exportTextFile(
      `${safeFileName(project.title)}-bundle.json`,
      JSON.stringify(bundle, null, 2),
      'application/json;charset=utf-8',
    );
    setNotice('Exported complete project JSON archive.');
  }

  const totalWords = chapters.reduce((s, c) => s + (c.wordCount || 0), 0);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Reports & Document Export"
        description="Generate submission-ready DOCX manuscripts, printable PDF reports, Markdown audits, and full structured backups."
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <Banner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <FileText className="w-5 h-5 text-indigo-600 mb-3" />
            <h2 className="text-base font-semibold text-slate-900">Complete Manuscript (DOCX)</h2>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              Exports title page, abstract, Chapters 1–5 ({totalWords.toLocaleString()} words), and formatted bibliography ({references.length} references in {project.citationStyle}).
            </p>
          </div>
          <div className="mt-5">
            <PrimaryButton onClick={handleDocx} disabled={busy}>
              <Download className="w-4 h-4" />
              {busy ? 'Building DOCX...' : 'Export .docx manuscript'}
            </PrimaryButton>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <Download className="w-5 h-5 text-violet-600 mb-3" />
            <h2 className="text-base font-semibold text-slate-900">Evaluation & Consistency Report (Markdown)</h2>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              Packages the latest 10-dimension evaluation breakdown and all Chapters 1–5 consistency findings with evidence and recommended fixes.
            </p>
          </div>
          <div className="mt-5">
            <SecondaryButton
              onClick={() => {
                exportReportMarkdown(project, evaluations[0] ?? null, consistencyChecks[0] ?? null);
                setNotice('Downloaded Markdown report.');
              }}
            >
              <Download className="w-4 h-4" />
              Download .md report
            </SecondaryButton>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <Printer className="w-5 h-5 text-slate-700 mb-3" />
            <h2 className="text-base font-semibold text-slate-900">Printable PDF Summary</h2>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              Uses your browser's native print-to-PDF layout for clean archival copies of the active manuscript overview and audit report.
            </p>
          </div>
          <div className="mt-5">
            <SecondaryButton onClick={() => window.print()}>
              <Printer className="w-4 h-4" />
              Print / Save as PDF
            </SecondaryButton>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <Download className="w-5 h-5 text-slate-700 mb-3" />
            <h2 className="text-base font-semibold text-slate-900">Full Project Backup (JSON)</h2>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              Downloads chapters, citations, system knowledge profiles, formatting rules, tasks, diagrams, and evaluations for safekeeping.
            </p>
          </div>
          <div className="mt-5">
            <SecondaryButton onClick={handleJsonArchive}>
              <Download className="w-4 h-4" />
              Export JSON backup
            </SecondaryButton>
          </div>
        </div>
      </div>
    </div>
  );
}
