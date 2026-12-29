import { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';
import { Copy, Download, Network, Trash2 } from 'lucide-react';
import { apiPostJson } from '../lib/api';
import { exportTextFile, safeFileName } from '../lib/exports';
import { createSubDoc, deleteSubDoc } from '../lib/firestoreService';
import {
  DIAGRAM_TYPES,
  type DiagramType,
  type FigurePrompt,
  type ResearchProject,
  type SystemProfile,
} from '../types';
import { Banner, EmptyState, PrimaryButton, SecondaryButton, SectionHeader } from './ui/Primitives';

mermaid.initialize({ startOnLoad: false, theme: 'neutral', securityLevel: 'strict' });

export function FigurePromptGeneratorModule({
  project,
  systemProfiles,
  figurePrompts,
  onRefresh,
}: {
  project: ResearchProject | null;
  systemProfiles: SystemProfile[];
  figurePrompts: FigurePrompt[];
  onRefresh: () => Promise<void>;
}) {
  const [figureNumber, setFigureNumber] = useState(`Figure ${figurePrompts.length + 1}`);
  const [title, setTitle] = useState('System Architecture Overview');
  const [diagramType, setDiagramType] = useState<DiagramType>('System Architecture');
  const [placement, setPlacement] = useState('Chapter 3, Section 3.2');
  const [visualStyle, setVisualStyle] = useState('Clean academic monochrome diagram with subtle indigo accents, crisp vector lines, white background');
  const [customNotes, setCustomNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedId, setSelectedId] = useState<string>(figurePrompts[0]?.id ?? '');
  const [activeTab, setActiveTab] = useState<'preview' | 'prompt' | 'mermaid' | 'plantuml'>('preview');
  const mermaidRef = useRef<HTMLDivElement>(null);

  const active = figurePrompts.find((f) => f.id === selectedId) ?? figurePrompts[0] ?? null;

  useEffect(() => {
    let cancelled = false;
    async function renderDiagram(): Promise<void> {
      if (!mermaidRef.current || !active?.mermaidSource || activeTab !== 'preview') return;
      try {
        mermaidRef.current.innerHTML = '';
        const cleanSrc = active.mermaidSource.replace(/^```mermaid\s*/i, '').replace(/```$/g, '').trim();
        const id = `mmd_${Date.now()}`;
        const { svg } = await mermaid.render(id, cleanSrc);
        if (!cancelled && mermaidRef.current) {
          mermaidRef.current.innerHTML = svg;
        }
      } catch {
        if (!cancelled && mermaidRef.current) {
          mermaidRef.current.innerHTML = `<div class="text-xs text-amber-700 p-4 bg-amber-50 border border-amber-200 rounded-lg">Unable to auto-render this Mermaid syntax. Open the Mermaid tab to inspect or edit the source code.</div>`;
        }
      }
    }
    void renderDiagram();
    return () => {
      cancelled = true;
    };
  }, [active?.id, active?.mermaidSource, activeTab]);

  if (!project) {
    return (
      <EmptyState
        title="Select a project to generate figure prompts"
        description="Generate editable Mermaid diagrams, PlantUML source, and figure prompts grounded in your actual system components."
      />
    );
  }

  async function handleGenerate(): Promise<void> {
    if (!project) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const sys = systemProfiles[0];
      const sysContext = sys
        ? JSON.stringify({
            frameworks: sys.frameworks,
            modules: (sys.modules ?? []).slice(0, 20),
            databaseTables: (sys.databaseTables ?? []).slice(0, 25),
            apiEndpoints: (sys.apiEndpoints ?? []).slice(0, 25),
            workflows: (sys.workflows ?? []).slice(0, 15),
          })
        : undefined;

      const res = await apiPostJson<{
        promptText: string;
        components: string;
        mermaidSource: string;
        plantUmlSource: string;
      }>('/api/ai/figure-prompt', {
        projectTitle: project.title,
        figureNumber,
        title,
        diagramType,
        placement,
        visualStyle,
        systemContext: sysContext,
        customNotes,
      });

      const saved = await createSubDoc<FigurePrompt>(project.id, 'figurePrompts', 'fig', {
        figureNumber: figureNumber.slice(0, 40),
        title: title.slice(0, 200),
        diagramType,
        placement: placement.slice(0, 200),
        promptText: String(res.promptText || '').slice(0, 19500),
        mermaidSource: String(res.mermaidSource || '').slice(0, 19500),
        plantUmlSource: String(res.plantUmlSource || '').slice(0, 19500),
        components: String(res.components || '').slice(0, 5800),
        visualStyle: visualStyle.slice(0, 950),
      });

      setSelectedId(saved.id);
      setActiveTab('preview');
      setFigureNumber(`Figure ${figurePrompts.length + 2}`);
      setNotice(`Generated prompt, Mermaid source, and PlantUML source for "${title}".`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate figure specification.');
    } finally {
      setBusy(false);
    }
  }

  function copyText(content: string, label: string): void {
    navigator.clipboard.writeText(content).then(() => {
      setNotice(`Copied ${label} to clipboard.`);
    });
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Figure & Diagram Prompt Generator"
        description="Generates editable Mermaid and PlantUML diagram sources alongside detailed figure specifications grounded in your project structure."
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <Banner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Figure number</label>
              <input type="text" value={figureNumber} onChange={(e) => setFigureNumber(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Diagram type</label>
              <select value={diagramType} onChange={(e) => setDiagramType(e.target.value as DiagramType)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {DIAGRAM_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Figure title</label>
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Manuscript placement</label>
            <input type="text" value={placement} onChange={(e) => setPlacement(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Visual style</label>
            <textarea rows={2} value={visualStyle} onChange={(e) => setVisualStyle(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg" />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Additional components / notes</label>
            <textarea rows={3} value={customNotes} onChange={(e) => setCustomNotes(e.target.value)} placeholder="Optional actors, tables, flows, or constraints..." className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg" />
          </div>

          <PrimaryButton onClick={handleGenerate} disabled={busy} className="w-full">
            <Network className="w-4 h-4" />
            {busy ? 'Generating diagram...' : 'Generate prompt & source'}
          </PrimaryButton>

          {figurePrompts.length > 0 && (
            <div className="pt-4 border-t border-slate-200">
              <div className="text-xs font-semibold text-slate-700 mb-2">Saved figures ({figurePrompts.length})</div>
              <ul className="space-y-1 max-h-56 overflow-y-auto">
                {figurePrompts.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedId(f.id)}
                      className={`text-left flex-1 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer truncate ${
                        f.id === active?.id ? 'bg-indigo-50 text-indigo-700 font-medium' : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {f.figureNumber}: {f.title}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteSubDoc(project.id, 'figurePrompts', f.id);
                        await onRefresh();
                      }}
                      className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                      aria-label="Delete figure"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {!active ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Generate your first diagram specification to preview rendered Mermaid markup, PlantUML code, and a reusable figure prompt.
            </div>
          ) : (
            <div>
              <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">{active.figureNumber}: {active.title}</h2>
                  <p className="text-xs text-slate-500">{active.diagramType} · {active.placement}</p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['preview', 'prompt', 'mermaid', 'plantuml'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveTab(tab)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize cursor-pointer ${
                        activeTab === tab ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab === 'plantuml' ? 'PlantUML' : tab}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-6">
                {activeTab === 'preview' && (
                  <div className="space-y-4">
                    <div ref={mermaidRef} className="overflow-x-auto p-4 bg-slate-50/60 border border-slate-200 rounded-lg flex justify-center min-h-[260px]" />
                    {active.components && (
                      <div className="text-xs text-slate-600">
                        <strong className="text-slate-900">Components & flows:</strong> {active.components}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'prompt' && (
                  <div className="space-y-3">
                    <pre className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 whitespace-pre-wrap leading-relaxed font-sans">
                      {active.promptText}
                    </pre>
                    <div className="flex gap-2">
                      <SecondaryButton onClick={() => copyText(active.promptText, 'prompt')}>
                        <Copy className="w-4 h-4" />
                        Copy prompt
                      </SecondaryButton>
                      <SecondaryButton onClick={() => exportTextFile(`${safeFileName(active.figureNumber)}.txt`, active.promptText)}>
                        <Download className="w-4 h-4" />
                        Export .txt
                      </SecondaryButton>
                    </div>
                  </div>
                )}

                {activeTab === 'mermaid' && (
                  <div className="space-y-3">
                    <pre className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 whitespace-pre-wrap font-mono overflow-x-auto">
                      {active.mermaidSource}
                    </pre>
                    <div className="flex gap-2">
                      <SecondaryButton onClick={() => copyText(active.mermaidSource, 'Mermaid source')}>
                        <Copy className="w-4 h-4" />
                        Copy Mermaid
                      </SecondaryButton>
                      <SecondaryButton onClick={() => exportTextFile(`${safeFileName(active.figureNumber)}.mmd`, active.mermaidSource)}>
                        <Download className="w-4 h-4" />
                        Export .mmd
                      </SecondaryButton>
                    </div>
                  </div>
                )}

                {activeTab === 'plantuml' && (
                  <div className="space-y-3">
                    <pre className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 whitespace-pre-wrap font-mono overflow-x-auto">
                      {active.plantUmlSource}
                    </pre>
                    <div className="flex gap-2">
                      <SecondaryButton onClick={() => copyText(active.plantUmlSource, 'PlantUML source')}>
                        <Copy className="w-4 h-4" />
                        Copy PlantUML
                      </SecondaryButton>
                      <SecondaryButton onClick={() => exportTextFile(`${safeFileName(active.figureNumber)}.puml`, active.plantUmlSource)}>
                        <Download className="w-4 h-4" />
                        Export .puml
                      </SecondaryButton>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
