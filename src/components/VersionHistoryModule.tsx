import { useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { countWords, deleteSubDoc, formatTimestamp, saveChapter, stripHtml } from '../lib/firestoreService';
import type { Chapter, ResearchProject, Revision } from '../types';
import { Banner, EmptyState, PrimaryButton, SectionHeader } from './ui/Primitives';

export function VersionHistoryModule({
  project,
  chapters,
  revisions,
  onRefresh,
}: {
  project: ResearchProject | null;
  chapters: Chapter[];
  revisions: Revision[];
  onRefresh: () => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState<string>(revisions[0]?.id ?? '');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  if (!project) {
    return (
      <EmptyState
        title="Select a project to inspect version history"
        description="Save revision snapshots from the Manuscript Editor to compare historical drafts and restore sections anytime."
      />
    );
  }

  const activeRev = revisions.find((r) => r.id === selectedId) ?? revisions[0] ?? null;
  const currentChapter = activeRev ? chapters.find((c) => c.id === activeRev.chapterId) ?? null : null;

  async function handleRestore(rev: Revision): Promise<void> {
    if (!project) return;
    setError('');
    try {
      const plain = stripHtml(rev.contentHtml);
      await saveChapter(project.id, rev.chapterId, {
        contentHtml: rev.contentHtml,
        plainText: plain,
        wordCount: countWords(plain),
      });
      setNotice(`Restored "${rev.label}" into ${rev.chapterTitle}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to restore snapshot.');
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Version History"
        description="Compare saved chapter snapshots against your current draft and restore earlier revisions without losing track of authorship."
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <Banner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      {revisions.length === 0 ? (
        <EmptyState
          title="No revision snapshots saved yet"
          description="Open the Manuscript Editor and click 'Snapshot' to capture named versions of any chapter."
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-700">
              Saved snapshots ({revisions.length})
            </div>
            <ul className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
              {revisions.map((r) => (
                <li key={r.id} className={`px-4 py-3 flex items-start justify-between gap-2 ${r.id === activeRev?.id ? 'bg-indigo-50/60' : 'hover:bg-slate-50'}`}>
                  <button type="button" onClick={() => setSelectedId(r.id)} className="text-left flex-1 min-w-0 cursor-pointer">
                    <div className="text-xs font-semibold text-slate-900 truncate">{r.label}</div>
                    <div className="text-[11px] text-slate-600 truncate mt-0.5">{r.chapterTitle}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                      {r.wordCount.toLocaleString()} words · {r.authorName} · {formatTimestamp(r.createdAt)}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteSubDoc(project.id, 'revisions', r.id);
                      await onRefresh();
                    }}
                    className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                    aria-label="Delete snapshot"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            {activeRev && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">{activeRev.label}</h2>
                    <p className="text-xs text-slate-500 mt-0.5">{activeRev.chapterTitle} · Saved {formatTimestamp(activeRev.createdAt)}</p>
                  </div>
                  <PrimaryButton onClick={() => handleRestore(activeRev)}>
                    <RotateCcw className="w-4 h-4" />
                    Restore this version
                  </PrimaryButton>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                    <div className="text-xs font-semibold text-slate-600 mb-2">
                      Snapshot ({activeRev.wordCount.toLocaleString()} words)
                    </div>
                    <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed font-serif max-h-[420px] overflow-y-auto">
                      {stripHtml(activeRev.contentHtml)}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <div className="text-xs font-semibold text-indigo-700 mb-2">
                      Current chapter ({(currentChapter?.wordCount || 0).toLocaleString()} words)
                    </div>
                    <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed font-serif max-h-[420px] overflow-y-auto">
                      {currentChapter?.plainText || 'Chapter not found.'}
                    </p>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
