import { useState } from 'react';
import { ScanText } from 'lucide-react';
import { apiPostJson } from '../lib/api';
import type { Chapter, ResearchProject, WritingProfile } from '../types';
import { Banner, EmptyState, PrimaryButton, SectionHeader } from './ui/Primitives';

interface StyleAnalysis {
  detectedStyle: string;
  readabilityLevel: string;
  formalityAssessment: string;
  perspectiveDetected: string;
  jargonDensity: string;
  passiveVoiceEstimate: string;
  coherenceSummary: string;
  strengths: string[];
  issues: string[];
  recommendations: string[];
  repeatedTerms: string[];
}

export function WritingStyleAnalyzerModule({
  project,
  chapters,
  writingProfiles,
}: {
  project: ResearchProject | null;
  chapters: Chapter[];
  writingProfiles: WritingProfile[];
}) {
  const [text, setText] = useState('');
  const [selectedChapterId, setSelectedChapterId] = useState(chapters[0]?.id ?? '');
  const [profileId, setProfileId] = useState(project?.defaultWritingProfileId ?? writingProfiles[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [analysis, setAnalysis] = useState<StyleAnalysis | null>(null);

  if (!project) {
    return (
      <EmptyState
        title="Select a project to analyze writing style"
        description="Evaluate formality, jargon density, readability, passive voice, perspective consistency, and repeated terminology."
      />
    );
  }

  async function handleAnalyze(): Promise<void> {
    if (text.trim().length < 25) {
      setError('Enter or load at least 25 characters to analyze.');
      return;
    }
    setBusy(true);
    setError('');
    const target = writingProfiles.find((p) => p.id === profileId);
    try {
      const res = await apiPostJson<StyleAnalysis>('/api/ai/style-analyze', {
        text,
        targetProfile: target
          ? {
              name: target.name,
              baseStyle: target.baseStyle,
              formality: target.formality,
              sentenceLength: target.sentenceLength,
              vocabularyComplexity: target.vocabularyComplexity,
              technicalTerminology: target.technicalTerminology,
              paragraphLength: target.paragraphLength,
              perspective: target.perspective,
            }
          : undefined,
      });
      setAnalysis(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Style analysis failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Writing Style Analyzer"
        description="Inspect readability, tone consistency, jargon density, perspective shifts, and repeated terms against a target writing profile."
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <select
              value={selectedChapterId}
              onChange={(e) => setSelectedChapterId(e.target.value)}
              className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {chapters.map((c) => (
                <option key={c.id} value={c.id}>{c.code}: {c.title}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const ch = chapters.find((c) => c.id === selectedChapterId);
                if (ch) setText((ch.plainText || '').slice(0, 12000));
              }}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap cursor-pointer"
            >
              Load text
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Compare against target profile</label>
            <select value={profileId} onChange={(e) => setProfileId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              {writingProfiles.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <textarea
            rows={10}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste chapter text here to run editorial style diagnostics..."
            className="w-full p-3 text-sm font-serif leading-relaxed border border-slate-300 rounded-lg"
          />

          <PrimaryButton onClick={handleAnalyze} disabled={busy} className="w-full">
            <ScanText className="w-4 h-4" />
            {busy ? 'Analyzing prose...' : 'Analyze writing style'}
          </PrimaryButton>
        </div>

        <div className="xl:col-span-7 space-y-4">
          {!analysis ? (
            <EmptyState
              title="No analysis run yet"
              description="Load a chapter or paste text on the left to inspect tone, readability, jargon, passive voice, and repeated phrases."
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pb-5 border-b border-slate-200">
                <Metric label="Detected style" value={analysis.detectedStyle} />
                <Metric label="Readability" value={analysis.readabilityLevel} />
                <Metric label="Formality" value={analysis.formalityAssessment} />
                <Metric label="Perspective" value={analysis.perspectiveDetected} />
                <Metric label="Jargon density" value={analysis.jargonDensity} />
                <Metric label="Passive voice" value={analysis.passiveVoiceEstimate} />
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-900 mb-1">Coherence summary</h3>
                <p className="text-sm text-slate-700 leading-relaxed">{analysis.coherenceSummary}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h3 className="text-xs font-semibold text-emerald-700 mb-1.5">Strengths</h3>
                  <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1">
                    {analysis.strengths.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-amber-700 mb-1.5">Issues identified</h3>
                  <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1">
                    {analysis.issues.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-indigo-700 mb-1.5">Actionable recommendations</h3>
                <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1">
                  {analysis.recommendations.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>

              {analysis.repeatedTerms.length > 0 && (
                <div className="pt-3 border-t border-slate-100 text-xs text-slate-600">
                  <strong className="text-slate-900">Repeated terms:</strong> {analysis.repeatedTerms.join(' · ')}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className="text-sm font-semibold text-slate-900 mt-0.5">{value}</div>
    </div>
  );
}
