import { useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { apiPostJson } from '../lib/api';
import { countWords, createSubDoc, formatTimestamp, saveChapter, stripHtml, updateSubDoc } from '../lib/firestoreService';
import {
  WRITING_OPERATIONS,
  type AiSuggestion,
  type Chapter,
  type ResearchProject,
  type WritingOperation,
  type WritingProfile,
} from '../types';
import { Banner, EmptyState, PrimaryButton, SecondaryButton, SectionHeader, StatusText, getSeverityTone } from './ui/Primitives';

export function AiWritingAssistantModule({
  project,
  chapters,
  writingProfiles,
  suggestions,
  onRefresh,
}: {
  project: ResearchProject | null;
  chapters: Chapter[];
  writingProfiles: WritingProfile[];
  suggestions: AiSuggestion[];
  onRefresh: () => Promise<void>;
}) {
  const [operation, setOperation] = useState<WritingOperation>('Academic Tone Improvement');
  const [selectedProfileId, setSelectedProfileId] = useState<string>(project?.defaultWritingProfileId ?? writingProfiles[0]?.id ?? '');
  const [selectedChapterId, setSelectedChapterId] = useState<string>(chapters[0]?.id ?? '');
  const [inputText, setInputText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [latest, setLatest] = useState<{
    id?: string;
    rewrittenText: string;
    explanation: string;
    keyChanges: string[];
    preservedCheck: string;
    repeatedPhrases: string[];
  } | null>(null);

  if (!project) {
    return (
      <EmptyState
        title="Select a project to use the AI Writing Assistant"
        description="Run grammar corrections, simplification, expansion, conciseness, and coherence checks using your writing style profiles."
      />
    );
  }

  const profile =
    writingProfiles.find((p) => p.id === selectedProfileId) ??
    writingProfiles.find((p) => p.id === project.defaultWritingProfileId) ??
    writingProfiles[0] ??
    null;

  async function handleRun(): Promise<void> {
    if (!project || !profile) return;
    if (inputText.trim().length < 15) {
      setError('Enter at least 15 characters of manuscript text.');
      return;
    }
    setBusy(true);
    setError('');
    setLatest(null);
    const ch = chapters.find((c) => c.id === selectedChapterId);

    try {
      const res = await apiPostJson<{
        rewrittenText: string;
        explanation: string;
        keyChanges: string[];
        preservedCheck: string;
        repeatedPhrases: string[];
      }>('/api/ai/writing', {
        text: inputText,
        operation,
        chapterContext: ch ? `${ch.code}: ${ch.title}` : undefined,
        profile: {
          name: profile.name,
          baseStyle: profile.baseStyle,
          formality: profile.formality,
          sentenceLength: profile.sentenceLength,
          vocabularyComplexity: profile.vocabularyComplexity,
          technicalTerminology: profile.technicalTerminology,
          paragraphLength: profile.paragraphLength,
          perspective: profile.perspective,
          notes: profile.notes ?? '',
        },
      });

      const saved = await createSubDoc<AiSuggestion>(project.id, 'aiSuggestions', 'sug', {
        chapterId: ch?.id ?? '',
        chapterTitle: ch ? `${ch.code}: ${ch.title}` : 'General draft',
        operation,
        styleName: profile.name,
        originalText: inputText.slice(0, 38000),
        suggestedText: res.rewrittenText.slice(0, 38000),
        explanation: res.explanation.slice(0, 5800),
        status: 'Pending Review',
      });

      setLatest({ id: saved.id, ...res });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate suggestion.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReviewDecision(suggestion: AiSuggestion, decision: 'Approved' | 'Rejected'): Promise<void> {
    if (!project) return;
    try {
      await updateSubDoc(project.id, 'aiSuggestions', suggestion.id, { status: decision });
      if (decision === 'Approved' && suggestion.chapterId) {
        const ch = chapters.find((c) => c.id === suggestion.chapterId);
        if (ch && ch.plainText.includes(suggestion.originalText.trim())) {
          const updatedHtml = ch.contentHtml.replace(suggestion.originalText.trim(), suggestion.suggestedText.trim());
          const plain = stripHtml(updatedHtml);
          await saveChapter(project.id, ch.id, {
            contentHtml: updatedHtml,
            plainText: plain,
            wordCount: countWords(plain),
          });
        }
      }
      setNotice(`Suggestion marked as ${decision}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update suggestion status.');
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="AI Writing Assistant"
        description="Apply grammar, tone, clarity, transition, and repetition edits using your active writing profile. Every suggestion requires review before application."
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <Banner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Operation</label>
              <select value={operation} onChange={(e) => setOperation(e.target.value as WritingOperation)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {WRITING_OPERATIONS.map((op) => (
                  <option key={op} value={op}>{op}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Writing profile</label>
              <select value={selectedProfileId} onChange={(e) => setSelectedProfileId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {writingProfiles.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700">Source chapter (optional)</label>
              {selectedChapterId && (
                <button
                  type="button"
                  onClick={() => {
                    const ch = chapters.find((c) => c.id === selectedChapterId);
                    if (ch) setInputText((ch.plainText || '').slice(0, 4000));
                  }}
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
                >
                  Load chapter excerpt
                </button>
              )}
            </div>
            <select value={selectedChapterId} onChange={(e) => setSelectedChapterId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              {chapters.map((c) => (
                <option key={c.id} value={c.id}>{c.code}: {c.title}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Manuscript paragraph(s)</label>
            <textarea
              rows={9}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Paste or load a paragraph to refine..."
              className="w-full p-3 text-sm font-serif leading-relaxed border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
            />
          </div>

          <PrimaryButton onClick={handleRun} disabled={busy} className="w-full">
            <Sparkles className="w-4 h-4" />
            {busy ? 'Analyzing & rewriting...' : 'Generate suggestion for review'}
          </PrimaryButton>
        </div>

        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Suggestion review output</h2>
          {!latest ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              Run an AI writing operation on the left to preview proposed edits alongside explanations and repetition flags.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="p-4 bg-indigo-50/40 border border-indigo-200 rounded-lg">
                <div className="text-xs font-semibold text-indigo-700 mb-1.5">Proposed revision</div>
                <p className="text-sm font-serif text-slate-900 whitespace-pre-wrap leading-relaxed">{latest.rewrittenText}</p>
              </div>
              <div className="text-sm text-slate-700">
                <strong className="text-slate-900">Explanation:</strong> {latest.explanation}
              </div>
              <div className="text-xs text-slate-600">{latest.preservedCheck}</div>
              {latest.keyChanges.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-1">Key changes</div>
                  <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1">
                    {latest.keyChanges.map((k, i) => (
                      <li key={i}>{k}</li>
                    ))}
                  </ul>
                </div>
              )}
              {latest.repeatedPhrases.length > 0 && (
                <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                  <strong>Repeated phrases detected:</strong> {latest.repeatedPhrases.join(', ')}
                </div>
              )}
              {latest.id && (
                <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-200">
                  <SecondaryButton
                    onClick={() => {
                      const s = suggestions.find((x) => x.id === latest.id);
                      if (s) void handleReviewDecision(s, 'Rejected');
                    }}
                  >
                    <X className="w-4 h-4" />
                    Reject
                  </SecondaryButton>
                  <PrimaryButton
                    onClick={() => {
                      const s = suggestions.find((x) => x.id === latest.id);
                      if (s) void handleReviewDecision(s, 'Approved');
                    }}
                  >
                    <Check className="w-4 h-4" />
                    Approve suggestion
                  </PrimaryButton>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Suggestion History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Suggestion review log ({suggestions.length})</h2>
        </div>
        {suggestions.length === 0 ? (
          <div className="px-6 py-8 text-sm text-slate-500">No AI writing suggestions logged yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-6 py-2.5">Operation</th>
                  <th className="px-4 py-2.5">Chapter</th>
                  <th className="px-4 py-2.5">Style</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-6 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suggestions.slice(0, 20).map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/60">
                    <td className="px-6 py-3 font-medium text-slate-900">{s.operation}</td>
                    <td className="px-4 py-3 text-slate-600">{s.chapterTitle || 'General'}</td>
                    <td className="px-4 py-3 text-slate-600">{s.styleName}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs tabular-nums">{formatTimestamp(s.createdAt)}</td>
                    <td className="px-6 py-3 text-right">
                      {s.status === 'Pending Review' ? (
                        <div className="inline-flex items-center gap-2">
                          <button type="button" onClick={() => handleReviewDecision(s, 'Approved')} className="text-xs font-medium text-emerald-700 hover:underline cursor-pointer">
                            Approve
                          </button>
                          <button type="button" onClick={() => handleReviewDecision(s, 'Rejected')} className="text-xs font-medium text-rose-700 hover:underline cursor-pointer">
                            Reject
                          </button>
                        </div>
                      ) : (
                        <StatusText label={s.status} tone={getSeverityTone(s.status)} />
                      )}
                    </td>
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
