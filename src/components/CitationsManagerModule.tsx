import { useState, type FormEvent } from 'react';
import { Copy, Download, Plus, Trash2 } from 'lucide-react';
import { formatCitation, formatInTextCitation } from '../lib/citations';
import { exportTextFile, safeFileName } from '../lib/exports';
import { createSubDoc, deleteSubDoc } from '../lib/firestoreService';
import type { CitationReference, CitationStyle, ReferenceType, ResearchProject } from '../types';
import { Banner, EmptyState, Modal, PrimaryButton, SecondaryButton, SectionHeader } from './ui/Primitives';

const REF_TYPES: ReferenceType[] = ['Journal Article', 'Book', 'Conference Paper', 'Thesis', 'Website', 'Report', 'Standard'];
const STYLES: CitationStyle[] = ['APA 7', 'IEEE', 'MLA', 'Chicago', 'Custom'];

export function CitationsManagerModule({
  project,
  references,
  onRefresh,
}: {
  project: ResearchProject | null;
  references: CitationReference[];
  onRefresh: () => Promise<void>;
}) {
  const [previewStyle, setPreviewStyle] = useState<CitationStyle>(project?.citationStyle ?? 'APA 7');
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [form, setForm] = useState({
    type: 'Journal Article' as ReferenceType,
    title: '',
    authors: '',
    year: new Date().getFullYear().toString(),
    source: '',
    volume: '',
    issue: '',
    pages: '',
    doi: '',
    url: '',
    notes: '',
  });

  if (!project) {
    return (
      <EmptyState
        title="Select a project to manage citations"
        description="Store verified academic references and format them deterministically in APA 7, IEEE, MLA, Chicago, or Custom styles."
      />
    );
  }

  async function handleAdd(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!project) return;
    if (!form.title.trim() || !form.authors.trim()) {
      setError('Authors and title are required.');
      return;
    }
    setError('');
    try {
      await createSubDoc(project.id, 'references', 'ref', {
        ...form,
        title: form.title.trim().slice(0, 400),
        authors: form.authors.trim().slice(0, 500),
        year: form.year.trim().slice(0, 20),
        source: form.source.trim().slice(0, 300),
      });
      setForm({
        type: 'Journal Article',
        title: '',
        authors: '',
        year: new Date().getFullYear().toString(),
        source: '',
        volume: '',
        issue: '',
        pages: '',
        doi: '',
        url: '',
        notes: '',
      });
      setModalOpen(false);
      setNotice('Reference added to bibliography.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save reference.');
    }
  }

  function exportBibliography(): void {
    if (!project) return;
    const text = references.map((r, i) => formatCitation(r, previewStyle, i + 1)).join('\n\n');
    exportTextFile(`${safeFileName(project.title)}-references-${previewStyle.toLowerCase().replace(/\s+/g, '')}.txt`, text);
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="References & Citation Manager"
        description="Only store verified sources you have inspected. Format bibliographies cleanly across APA 7, IEEE, MLA, Chicago, and Custom styles."
        actions={
          <>
            <select
              value={previewStyle}
              onChange={(e) => setPreviewStyle(e.target.value as CitationStyle)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {STYLES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            {references.length > 0 && (
              <SecondaryButton onClick={exportBibliography}>
                <Download className="w-4 h-4" />
                Export list
              </SecondaryButton>
            )}
            <PrimaryButton onClick={() => setModalOpen(true)}>
              <Plus className="w-4 h-4" />
              Add reference
            </PrimaryButton>
          </>
        }
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <Banner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      {references.length === 0 ? (
        <EmptyState
          title="No references added yet"
          description="Add journal articles, books, conference papers, theses, or standards to build a formatted bibliography."
          action={
            <PrimaryButton onClick={() => setModalOpen(true)}>
              <Plus className="w-4 h-4" />
              Add first reference
            </PrimaryButton>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {references.map((ref, idx) => {
            const full = formatCitation(ref, previewStyle, idx + 1);
            const inText = formatInTextCitation(ref, previewStyle, idx + 1);
            return (
              <div key={ref.id} className="p-5 flex items-start justify-between gap-4 hover:bg-slate-50/50">
                <div className="min-w-0 space-y-1">
                  <div className="text-xs text-slate-500">
                    {ref.type} · In-text: <span className="font-mono text-indigo-700">{inText}</span>
                  </div>
                  <p className="text-sm text-slate-900 font-serif leading-relaxed">{full}</p>
                  {ref.notes && <p className="text-xs text-slate-500">{ref.notes}</p>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(full);
                      setNotice('Copied formatted citation.');
                    }}
                    className="p-1.5 text-slate-500 hover:text-indigo-700 cursor-pointer"
                    aria-label="Copy formatted citation"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteSubDoc(project.id, 'references', ref.id);
                      await onRefresh();
                    }}
                    className="p-1.5 text-slate-400 hover:text-rose-700 cursor-pointer"
                    aria-label="Delete reference"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} title="Add verified reference" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleAdd} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Source type</label>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ReferenceType })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {REF_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Year *</label>
              <input type="text" required value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Authors *</label>
            <input type="text" required value={form.authors} onChange={(e) => setForm({ ...form, authors: e.target.value })} placeholder="e.g., Santos, M., & Reyes, J." className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Title *</label>
            <input type="text" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Journal / Publisher / Conference</label>
            <input type="text" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <input type="text" placeholder="Vol." value={form.volume} onChange={(e) => setForm({ ...form, volume: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <input type="text" placeholder="Issue" value={form.issue} onChange={(e) => setForm({ ...form, issue: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <input type="text" placeholder="Pages" value={form.pages} onChange={(e) => setForm({ ...form, pages: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input type="text" placeholder="DOI (optional)" value={form.doi} onChange={(e) => setForm({ ...form, doi: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <input type="url" placeholder="URL (optional)" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-200">
            <SecondaryButton onClick={() => setModalOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save reference</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
