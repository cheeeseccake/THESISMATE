import { useState, type FormEvent } from 'react';
import { Check, Plus, Sparkles, Trash2 } from 'lucide-react';
import { apiPostJson } from '../lib/api';
import { createSubDoc, deleteSubDoc, updateProject } from '../lib/firestoreService';
import {
  WRITING_STYLES,
  type BaseWritingStyle,
  type Formality,
  type ParagraphLength,
  type ResearchProject,
  type SentenceLength,
  type TechnicalTerminology,
  type VocabularyComplexity,
  type WritingPerspective,
  type WritingProfile,
} from '../types';
import { Banner, EmptyState, PrimaryButton, SecondaryButton, SectionHeader, StatusText } from './ui/Primitives';

export function WritingStyleSelectorModule({
  project,
  writingProfiles,
  onRefresh,
}: {
  project: ResearchProject | null;
  writingProfiles: WritingProfile[];
  onRefresh: () => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [baseStyle, setBaseStyle] = useState<BaseWritingStyle>('Natural Writing');
  const [formality, setFormality] = useState<Formality>('Balanced');
  const [sentenceLength, setSentenceLength] = useState<SentenceLength>('Balanced');
  const [vocabularyComplexity, setVocabularyComplexity] = useState<VocabularyComplexity>('Moderate');
  const [technicalTerminology, setTechnicalTerminology] = useState<TechnicalTerminology>('Explain');
  const [paragraphLength, setParagraphLength] = useState<ParagraphLength>('Medium');
  const [perspective, setPerspective] = useState<WritingPerspective>('Third-person');
  const [notes, setNotes] = useState('');

  const [sampleText, setSampleText] = useState(
    'The proposed web application utilizes an asynchronous queue orchestration layer coupled with normalized relational schemas to ensure referential integrity and non-blocking execution during high-throughput archival ingestion.',
  );
  const [previewResult, setPreviewResult] = useState<{ rewrittenText: string; explanation: string; preservedCheck: string } | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  if (!project) {
    return (
      <EmptyState
        title="Select a project to configure writing styles"
        description="Save custom writing profiles, pick your project default, and preview how paragraphs transform across all five styles."
      />
    );
  }

  function applyBaseStyle(styleId: BaseWritingStyle): void {
    setBaseStyle(styleId);
    const match = WRITING_STYLES.find((s) => s.id === styleId);
    if (match) {
      setFormality(match.defaults.formality);
      setSentenceLength(match.defaults.sentenceLength);
      setVocabularyComplexity(match.defaults.vocabularyComplexity);
      setTechnicalTerminology(match.defaults.technicalTerminology);
      setParagraphLength(match.defaults.paragraphLength);
      setPerspective(match.defaults.perspective);
    }
  }

  async function handleSaveProfile(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!project) return;
    if (!name.trim()) {
      setError('Give your custom profile a name.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await createSubDoc(project.id, 'writingProfiles', 'wp', {
        name: name.trim().slice(0, 120),
        baseStyle,
        formality,
        sentenceLength,
        vocabularyComplexity,
        technicalTerminology,
        paragraphLength,
        perspective,
        notes: notes.trim().slice(0, 800),
        isDefault: false,
      });
      setName('');
      setNotes('');
      setNotice('Custom writing profile saved to project.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save writing profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSetDefault(profileId: string): Promise<void> {
    if (!project) return;
    try {
      await updateProject(project.id, { defaultWritingProfileId: profileId });
      setNotice('Project-wide default writing profile updated.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to set default writing profile.');
    }
  }

  async function handleLivePreview(): Promise<void> {
    if (sampleText.trim().length < 15) {
      setError('Enter a sample paragraph of at least 15 characters to preview.');
      return;
    }
    setPreviewing(true);
    setError('');
    try {
      const res = await apiPostJson<{ rewrittenText: string; explanation: string; preservedCheck: string }>('/api/ai/writing', {
        text: sampleText,
        operation: 'Style Rewrite',
        profile: {
          name: name.trim() || baseStyle,
          baseStyle,
          formality,
          sentenceLength,
          vocabularyComplexity,
          technicalTerminology,
          paragraphLength,
          perspective,
          notes,
        },
        chapterContext: 'Live Style Preview',
      });
      setPreviewResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview generation failed.');
    } finally {
      setPreviewing(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Writing Style Selector"
        description="Choose from five selectable academic styles, customize tone controls, save reusable profiles, and preview rewrites before touching your manuscript."
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <Banner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      {/* 5 Selectable Writing Styles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {WRITING_STYLES.map((style) => {
          const active = baseStyle === style.id;
          return (
            <button
              key={style.id}
              type="button"
              onClick={() => applyBaseStyle(style.id)}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                active
                  ? 'bg-indigo-50/70 border-indigo-500 text-slate-900'
                  : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">{style.id}</span>
                {active && <Check className="w-4 h-4 text-indigo-600 shrink-0" />}
              </div>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{style.description}</p>
            </button>
          );
        })}
      </div>

      {/* Customizer + Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <form onSubmit={handleSaveProfile} className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Customize profile parameters</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <SelectField label="Formality" value={formality} onChange={(v) => setFormality(v as Formality)} options={['Casual', 'Balanced', 'Formal']} />
            <SelectField label="Sentence length" value={sentenceLength} onChange={(v) => setSentenceLength(v as SentenceLength)} options={['Short', 'Balanced', 'Detailed']} />
            <SelectField label="Vocabulary complexity" value={vocabularyComplexity} onChange={(v) => setVocabularyComplexity(v as VocabularyComplexity)} options={['Basic', 'Moderate', 'Advanced']} />
            <SelectField label="Technical terminology" value={technicalTerminology} onChange={(v) => setTechnicalTerminology(v as TechnicalTerminology)} options={['Avoid', 'Explain', 'Allow']} />
            <SelectField label="Paragraph length" value={paragraphLength} onChange={(v) => setParagraphLength(v as ParagraphLength)} options={['Short', 'Medium', 'Long']} />
            <SelectField label="Writing perspective" value={perspective} onChange={(v) => setPerspective(v as WritingPerspective)} options={['First-person plural', 'Third-person', 'Neutral']} />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Save as profile name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Chapter 4 Clear Technical Voice"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes (optional)</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any specific guidance for preserving author voice..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <PrimaryButton type="submit" disabled={saving}>
              <Plus className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save custom profile'}
            </PrimaryButton>
            <SecondaryButton onClick={handleLivePreview} disabled={previewing}>
              <Sparkles className="w-4 h-4" />
              {previewing ? 'Previewing...' : 'Generate live preview'}
            </SecondaryButton>
          </div>
        </form>

        {/* Live side-by-side comparison */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Live style preview</h2>
              <p className="text-xs text-slate-500">Compare original and rewritten paragraphs with meaning preserved</p>
            </div>
            <StatusText label={baseStyle} tone="accent" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Original paragraph</label>
              <textarea
                rows={8}
                value={sampleText}
                onChange={(e) => setSampleText(e.target.value)}
                className="w-full p-3.5 text-sm font-serif leading-relaxed border border-slate-300 rounded-lg bg-slate-50/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-indigo-700 mb-1.5">Rewritten preview</label>
              <div className="min-h-[196px] p-3.5 text-sm font-serif leading-relaxed border border-indigo-200 rounded-lg bg-indigo-50/30 text-slate-900 whitespace-pre-wrap">
                {previewing
                  ? 'Transforming paragraph with Gemini using your selected style parameters...'
                  : previewResult
                  ? previewResult.rewrittenText
                  : 'Click "Generate live preview" to compare how your paragraph reads in this style.'}
              </div>
            </div>
          </div>

          {previewResult && (
            <div className="text-xs text-slate-600 border-t border-slate-100 pt-3">
              <strong className="text-slate-900">Editorial note:</strong> {previewResult.explanation} · {previewResult.preservedCheck}
            </div>
          )}
        </div>
      </div>

      {/* Saved Profiles Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Saved project writing profiles</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                <th className="px-6 py-2.5">Profile Name</th>
                <th className="px-4 py-2.5">Base Style</th>
                <th className="px-4 py-2.5">Formality / Terms</th>
                <th className="px-4 py-2.5">Perspective</th>
                <th className="px-6 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {writingProfiles.map((p) => {
                const isDefault = p.id === project.defaultWritingProfileId;
                return (
                  <tr key={p.id} className="hover:bg-slate-50/60">
                    <td className="px-6 py-3 font-medium text-slate-900">
                      {p.name}
                      {isDefault && <span className="ml-2 text-xs font-medium text-emerald-700">Project Default</span>}
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{p.baseStyle}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{p.formality} · {p.technicalTerminology}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{p.perspective}</td>
                    <td className="px-6 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {!isDefault && (
                          <button
                            type="button"
                            onClick={() => handleSetDefault(p.id)}
                            className="text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
                          >
                            Set default
                          </button>
                        )}
                        {!isDefault && (
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteSubDoc(project.id, 'writingProfiles', p.id);
                              await onRefresh();
                            }}
                            aria-label={`Delete ${p.name}`}
                            className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  options: string[];
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-700 mb-1">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-800"
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </select>
    </div>
  );
}
