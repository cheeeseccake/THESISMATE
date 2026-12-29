import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import TextAlign from '@tiptap/extension-text-align';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  Bold,
  Check,
  History,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Save,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { apiPostJson } from '../lib/api';
import { countWords, createRevision, createSubDoc, saveChapter, stripHtml } from '../lib/firestoreService';
import type {
  Chapter,
  ChapterStatus,
  ResearchProject,
  WritingOperation,
  WritingProfile,
} from '../types';
import { WRITING_OPERATIONS } from '../types';
import { Banner, EmptyState, Modal, PrimaryButton, SecondaryButton, SectionHeader, StatusText } from './ui/Primitives';

interface AiPreview {
  operation: WritingOperation;
  originalText: string;
  rewrittenText: string;
  explanation: string;
  keyChanges: string[];
  preservedCheck: string;
  styleName: string;
}

export function ManuscriptEditorModule({
  project,
  chapters,
  writingProfiles,
  authorName,
  onRefresh,
  onOpenStyleStudio,
}: {
  project: ResearchProject | null;
  chapters: Chapter[];
  writingProfiles: WritingProfile[];
  authorName: string;
  onRefresh: () => Promise<void>;
  onOpenStyleStudio: () => void;
}) {
  const sortedChapters = [...chapters].sort((a, b) => a.order - b.order);
  const [activeChapterId, setActiveChapterId] = useState<string>(sortedChapters[0]?.id ?? '');
  const activeChapter = sortedChapters.find((c) => c.id === activeChapterId) ?? sortedChapters[0] ?? null;

  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [wordCount, setWordCount] = useState(activeChapter?.wordCount ?? 0);

  // Quick AI assistant state
  const [aiOp, setAiOp] = useState<WritingOperation>('Style Rewrite');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiPreview, setAiPreview] = useState<AiPreview | null>(null);
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const [snapshotLabel, setSnapshotLabel] = useState('');

  const debounceRef = useRef<number | null>(null);
  const activeChapterIdRef = useRef<string>(activeChapter?.id ?? '');
  activeChapterIdRef.current = activeChapter?.id ?? '';

  // Determine effective writing profile (chapter override > project default > first profile)
  const effectiveProfile: WritingProfile | null =
    writingProfiles.find((p) => p.id === activeChapter?.writingProfileOverrideId) ??
    writingProfiles.find((p) => p.id === project?.defaultWritingProfileId) ??
    writingProfiles.find((p) => p.isDefault) ??
    writingProfiles[0] ??
    null;

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder: 'Begin writing this chapter. Select text to rewrite with your active writing style profile...',
      }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
    ],
    content: activeChapter?.contentHtml ?? '',
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      const plain = stripHtml(html);
      const wc = countWords(plain);
      setWordCount(wc);
      if (!project || !activeChapterIdRef.current) return;
      setSaveState('saving');
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      const chId = activeChapterIdRef.current;
      debounceRef.current = window.setTimeout(() => {
        saveChapter(project.id, chId, {
          contentHtml: html,
          plainText: plain,
          wordCount: wc,
        })
          .then(() => {
            setSaveState('saved');
          })
          .catch(() => {
            setSaveState('error');
          });
      }, 1500);
    },
  });

  useEffect(() => {
    if (!activeChapter && sortedChapters[0]) {
      setActiveChapterId(sortedChapters[0].id);
    }
  }, [activeChapter, sortedChapters]);

  useEffect(() => {
    if (editor && activeChapter) {
      const current = editor.getHTML();
      if (current !== activeChapter.contentHtml) {
        editor.commands.setContent(activeChapter.contentHtml || '', { emitUpdate: false });
      }
      setWordCount(activeChapter.wordCount || countWords(stripHtml(activeChapter.contentHtml || '')));
      setSaveState('idle');
    }
  }, [activeChapter?.id, editor]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, []);

  if (!project) {
    return (
      <EmptyState
        title="Select a project to open the Manuscript Editor"
        description="Create or choose a research project first to edit Chapters 1–5 with autosave and AI writing style controls."
      />
    );
  }

  async function handleManualSave(): Promise<void> {
    if (!editor || !activeChapter || !project) return;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    setSaveState('saving');
    setError('');
    try {
      const html = editor.getHTML();
      const plain = stripHtml(html);
      const wc = countWords(plain);
      await saveChapter(project.id, activeChapter.id, {
        contentHtml: html,
        plainText: plain,
        wordCount: wc,
      });
      setSaveState('saved');
      setNotice(`Saved ${activeChapter.code} (${wc.toLocaleString()} words).`);
      await onRefresh();
    } catch (err) {
      setSaveState('error');
      setError(err instanceof Error ? err.message : 'Failed to save chapter.');
    }
  }

  async function handleSnapshot(): Promise<void> {
    if (!editor || !activeChapter || !project) return;
    try {
      const html = editor.getHTML();
      const wc = countWords(stripHtml(html));
      await createRevision(project.id, {
        chapterId: activeChapter.id,
        chapterTitle: `${activeChapter.code}: ${activeChapter.title}`,
        label: snapshotLabel.trim() || `Manual snapshot (${new Date().toLocaleTimeString()})`,
        contentHtml: html,
        wordCount: wc,
        authorName: authorName || 'Researcher',
      });
      setSnapshotLabel('');
      setSnapshotOpen(false);
      setNotice(`Revision snapshot created for ${activeChapter.code}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save revision snapshot.');
    }
  }

  async function handleOverrideProfile(profileId: string): Promise<void> {
    if (!activeChapter || !project) return;
    try {
      await saveChapter(project.id, activeChapter.id, { writingProfileOverrideId: profileId });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set chapter writing style override.');
    }
  }

  async function handleStatusChange(status: ChapterStatus): Promise<void> {
    if (!activeChapter || !project) return;
    try {
      await saveChapter(project.id, activeChapter.id, { status });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update chapter status.');
    }
  }

  async function handleRunQuickAi(): Promise<void> {
    if (!editor || !activeChapter || !project || !effectiveProfile) return;
    const { from, to } = editor.state.selection;
    const selectedText = from !== to ? editor.state.doc.textBetween(from, to, ' ') : stripHtml(editor.getHTML()).slice(0, 3000);

    if (selectedText.trim().length < 15) {
      setError('Select a paragraph or write at least 15 characters before running the AI Writing Assistant.');
      return;
    }

    setAiBusy(true);
    setError('');
    try {
      const result = await apiPostJson<{
        rewrittenText: string;
        explanation: string;
        keyChanges: string[];
        preservedCheck: string;
      }>('/api/ai/writing', {
        text: selectedText,
        operation: aiOp,
        chapterContext: `${activeChapter.code}: ${activeChapter.title}`,
        profile: {
          name: effectiveProfile.name,
          baseStyle: effectiveProfile.baseStyle,
          formality: effectiveProfile.formality,
          sentenceLength: effectiveProfile.sentenceLength,
          vocabularyComplexity: effectiveProfile.vocabularyComplexity,
          technicalTerminology: effectiveProfile.technicalTerminology,
          paragraphLength: effectiveProfile.paragraphLength,
          perspective: effectiveProfile.perspective,
          notes: effectiveProfile.notes ?? '',
        },
      });

      setAiPreview({
        operation: aiOp,
        originalText: selectedText,
        rewrittenText: result.rewrittenText,
        explanation: result.explanation,
        keyChanges: result.keyChanges,
        preservedCheck: result.preservedCheck,
        styleName: effectiveProfile.name,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI writing request failed.');
    } finally {
      setAiBusy(false);
    }
  }

  async function handleApproveSuggestion(): Promise<void> {
    if (!editor || !aiPreview || !activeChapter || !project) return;
    const { from, to } = editor.state.selection;
    if (from !== to) {
      editor.chain().focus().insertContentAt({ from, to }, aiPreview.rewrittenText).run();
    } else {
      editor.commands.setContent(
        aiPreview.rewrittenText
          .split(/\n{2,}/)
          .map((p) => `<p>${p.trim()}</p>`)
          .join(''),
      );
    }
    try {
      await createSubDoc(project.id, 'aiSuggestions', 'sug', {
        chapterId: activeChapter.id,
        chapterTitle: `${activeChapter.code}: ${activeChapter.title}`,
        operation: aiPreview.operation,
        styleName: aiPreview.styleName,
        originalText: aiPreview.originalText.slice(0, 38000),
        suggestedText: aiPreview.rewrittenText.slice(0, 38000),
        explanation: aiPreview.explanation.slice(0, 5800),
        status: 'Approved',
      });
      setAiPreview(null);
      setNotice('Suggestion approved and applied to editor. Autosaving...');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Applied locally, but failed to log approval history.');
    }
  }

  async function handleRejectSuggestion(): Promise<void> {
    if (!aiPreview || !activeChapter || !project) return;
    try {
      await createSubDoc(project.id, 'aiSuggestions', 'sug', {
        chapterId: activeChapter.id,
        chapterTitle: `${activeChapter.code}: ${activeChapter.title}`,
        operation: aiPreview.operation,
        styleName: aiPreview.styleName,
        originalText: aiPreview.originalText.slice(0, 38000),
        suggestedText: aiPreview.rewrittenText.slice(0, 38000),
        explanation: aiPreview.explanation.slice(0, 5800),
        status: 'Rejected',
      });
    } catch {
      // Non-blocking audit log
    }
    setAiPreview(null);
    setNotice('Suggestion rejected. Your original manuscript was untouched.');
  }

  return (
    <div>
      <SectionHeader
        title="Manuscript Editor"
        description={`Editing "${project.title}" · Every AI change requires explicit approval before altering your text.`}
        actions={
          <>
            <StatusText
              label={
                saveState === 'saving'
                  ? 'Saving...'
                  : saveState === 'saved'
                  ? 'Saved'
                  : saveState === 'error'
                  ? 'Save error'
                  : `${wordCount.toLocaleString()} words`
              }
              tone={saveState === 'error' ? 'danger' : saveState === 'saved' ? 'success' : 'neutral'}
            />
            <SecondaryButton onClick={() => setSnapshotOpen(true)}>
              <History className="w-4 h-4" />
              Snapshot
            </SecondaryButton>
            <PrimaryButton onClick={handleManualSave} disabled={saveState === 'saving'}>
              <Save className="w-4 h-4" />
              Save
            </PrimaryButton>
          </>
        }
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <Banner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Chapter list rail */}
        <div className="xl:col-span-3 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-700">
            Manuscript chapters
          </div>
          <ul className="divide-y divide-slate-100">
            {sortedChapters.map((ch) => {
              const selected = ch.id === activeChapter?.id;
              return (
                <li key={ch.id}>
                  <button
                    type="button"
                    onClick={() => setActiveChapterId(ch.id)}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                      selected ? 'bg-indigo-50 text-indigo-900' : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">{ch.code}</span>
                      <span className="text-[11px] text-slate-500 tabular-nums">{(ch.wordCount || 0).toLocaleString()} w</span>
                    </div>
                    <div className="text-xs mt-0.5 truncate text-slate-600">{ch.title}</div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Main TipTap canvas + Writing Style bar */}
        <div className="xl:col-span-9 space-y-4">
          {/* Prominent inline Writing Style Selector & Quick AI toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-0.5">Active writing style</label>
                <select
                  value={activeChapter?.writingProfileOverrideId ?? ''}
                  onChange={(e) => handleOverrideProfile(e.target.value)}
                  className="px-2.5 py-1.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
                >
                  <option value="">
                    Project Default ({writingProfiles.find((p) => p.id === project.defaultWritingProfileId)?.baseStyle ?? 'College Level'})
                  </option>
                  {writingProfiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      Override: {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-0.5">Chapter status</label>
                <select
                  value={activeChapter?.status ?? 'Drafting'}
                  onChange={(e) => handleStatusChange(e.target.value as ChapterStatus)}
                  className="px-2.5 py-1.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
                >
                  {(['Not Started', 'Drafting', 'For Review', 'Approved'] as ChapterStatus[]).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={onOpenStyleStudio}
                className="self-end text-xs font-medium text-indigo-600 hover:text-indigo-700 pb-1.5 cursor-pointer whitespace-nowrap"
              >
                Customize styles
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={aiOp}
                onChange={(e) => setAiOp(e.target.value as WritingOperation)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
              >
                {WRITING_OPERATIONS.map((op) => (
                  <option key={op} value={op}>{op}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleRunQuickAi}
                disabled={aiBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-violet-600 hover:bg-violet-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {aiBusy ? 'Generating preview...' : 'Review AI edit'}
              </button>
            </div>
          </div>

          {/* Editor document sheet */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* Formatting toolbar */}
            {editor && (
              <div className="px-4 py-2 border-b border-slate-200 bg-slate-50/70 flex items-center gap-1 flex-wrap">
                <ToolbarBtn active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} label="Bold">
                  <Bold className="w-4 h-4" />
                </ToolbarBtn>
                <ToolbarBtn active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} label="Italic">
                  <Italic className="w-4 h-4" />
                </ToolbarBtn>
                <span className="w-px h-4 bg-slate-300 mx-1" />
                <ToolbarBtn active={editor.isActive('heading', { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} label="Heading 1">
                  <span className="text-xs font-bold">H1</span>
                </ToolbarBtn>
                <ToolbarBtn active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} label="Heading 2">
                  <span className="text-xs font-bold">H2</span>
                </ToolbarBtn>
                <ToolbarBtn active={editor.isActive('heading', { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} label="Heading 3">
                  <span className="text-xs font-bold">H3</span>
                </ToolbarBtn>
                <span className="w-px h-4 bg-slate-300 mx-1" />
                <ToolbarBtn active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()} label="Bullet list">
                  <List className="w-4 h-4" />
                </ToolbarBtn>
                <ToolbarBtn active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()} label="Ordered list">
                  <ListOrdered className="w-4 h-4" />
                </ToolbarBtn>
                <ToolbarBtn active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()} label="Quote">
                  <Quote className="w-4 h-4" />
                </ToolbarBtn>
                <span className="w-px h-4 bg-slate-300 mx-1" />
                <ToolbarBtn active={editor.isActive({ textAlign: 'left' })} onClick={() => editor.chain().focus().setTextAlign('left').run()} label="Align left">
                  <AlignLeft className="w-4 h-4" />
                </ToolbarBtn>
                <ToolbarBtn active={editor.isActive({ textAlign: 'center' })} onClick={() => editor.chain().focus().setTextAlign('center').run()} label="Align center">
                  <AlignCenter className="w-4 h-4" />
                </ToolbarBtn>
                <ToolbarBtn active={editor.isActive({ textAlign: 'justify' })} onClick={() => editor.chain().focus().setTextAlign('justify').run()} label="Justify">
                  <AlignJustify className="w-4 h-4" />
                </ToolbarBtn>
                <span className="w-px h-4 bg-slate-300 mx-1" />
                <ToolbarBtn active={false} onClick={() => editor.chain().focus().undo().run()} label="Undo">
                  <Undo2 className="w-4 h-4" />
                </ToolbarBtn>
                <ToolbarBtn active={false} onClick={() => editor.chain().focus().redo().run()} label="Redo">
                  <Redo2 className="w-4 h-4" />
                </ToolbarBtn>
              </div>
            )}

            <div className="px-8 sm:px-12 py-8 max-w-4xl mx-auto">
              {activeChapter && (
                <div className="mb-6 pb-4 border-b border-slate-100">
                  <div className="text-xs font-medium text-indigo-700">{activeChapter.code}</div>
                  <h2 className="text-xl font-semibold text-slate-900 mt-0.5 font-serif">{activeChapter.title}</h2>
                </div>
              )}
              <div className="tiptap-manuscript">
                <EditorContent editor={editor} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Live AI Edit Approval Modal (Original vs Rewritten) */}
      <Modal
        open={!!aiPreview}
        title={`Review suggested change · ${aiPreview?.operation ?? ''}`}
        onClose={() => setAiPreview(null)}
        maxWidth="max-w-4xl"
      >
        {aiPreview && (
          <div className="space-y-4">
            <div className="text-xs text-slate-600">
              Style applied: <strong className="text-slate-900">{aiPreview.styleName}</strong> · {aiPreview.preservedCheck}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                <div className="text-xs font-semibold text-slate-600 mb-2">Original text</div>
                <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed font-serif">
                  {aiPreview.originalText}
                </p>
              </div>
              <div className="bg-indigo-50/40 border border-indigo-200 rounded-lg p-4">
                <div className="text-xs font-semibold text-indigo-700 mb-2">Suggested rewrite</div>
                <p className="text-sm text-slate-900 whitespace-pre-wrap leading-relaxed font-serif">
                  {aiPreview.rewrittenText}
                </p>
              </div>
            </div>

            <div className="text-sm text-slate-700 border-t border-slate-200 pt-3">
              <strong className="text-slate-900">Why these changes were proposed:</strong> {aiPreview.explanation}
              {aiPreview.keyChanges.length > 0 && (
                <ul className="list-disc pl-5 mt-2 space-y-1 text-xs text-slate-600">
                  {aiPreview.keyChanges.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
              <SecondaryButton onClick={handleRejectSuggestion}>
                <X className="w-4 h-4" />
                Reject & keep original
              </SecondaryButton>
              <PrimaryButton onClick={handleApproveSuggestion}>
                <Check className="w-4 h-4" />
                Approve & apply
              </PrimaryButton>
            </div>
          </div>
        )}
      </Modal>

      {/* Revision snapshot modal */}
      <Modal open={snapshotOpen} title="Save version snapshot" onClose={() => setSnapshotOpen(false)} maxWidth="max-w-md">
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Save a permanent snapshot of <strong>{activeChapter?.code}</strong> to Version History before making major edits.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Snapshot label</label>
            <input
              type="text"
              value={snapshotLabel}
              onChange={(e) => setSnapshotLabel(e.target.value)}
              placeholder="e.g., Pre-adviser review draft"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <SecondaryButton onClick={() => setSnapshotOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton onClick={handleSnapshot}>Save snapshot</PrimaryButton>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function ToolbarBtn({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`p-1.5 rounded-md transition-colors cursor-pointer ${
        active ? 'bg-indigo-100 text-indigo-700' : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
      }`}
    >
      {children}
    </button>
  );
}
