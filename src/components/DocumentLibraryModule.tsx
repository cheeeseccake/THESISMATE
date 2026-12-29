import { useRef, useState } from 'react';
import { Eye, Search, Trash2, Upload } from 'lucide-react';
import { createSubDoc, deleteSubDoc, formatTimestamp } from '../lib/firestoreService';
import type { DocumentCategory, LibraryDocument, ResearchProject } from '../types';
import { Banner, EmptyState, Modal, PrimaryButton, SectionHeader } from './ui/Primitives';

const CATEGORIES: DocumentCategory[] = [
  'Formatting Guide',
  'Sample Manuscript',
  'Literature PDF',
  'Testing Evidence',
  'Research Notes',
  'Other',
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentLibraryModule({
  project,
  documents,
  onRefresh,
}: {
  project: ResearchProject | null;
  documents: LibraryDocument[];
  onRefresh: () => Promise<void>;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | DocumentCategory>('All');
  const [uploadCategory, setUploadCategory] = useState<DocumentCategory>('Research Notes');
  const [previewDoc, setPreviewDoc] = useState<LibraryDocument | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  if (!project) {
    return (
      <EmptyState
        title="Select a project to view its Document Library"
        description="Store project-specific formatting guides, literature notes, testing evidence, and sample manuscripts."
      />
    );
  }

  async function handleFileUpload(file: File): Promise<void> {
    if (!project) return;
    setUploading(true);
    setError('');
    try {
      let summary = '';
      const lower = file.name.toLowerCase();
      if (
        lower.endsWith('.txt') ||
        lower.endsWith('.md') ||
        lower.endsWith('.csv') ||
        lower.endsWith('.json') ||
        lower.endsWith('.sql')
      ) {
        const text = await file.text();
        summary = text.slice(0, 18000);
      } else {
        summary = `Uploaded ${file.type || 'binary document'} (${formatBytes(file.size)}). Use the PDF Format Analyzer or ZIP System Analyzer for deep content extraction.`;
      }

      await createSubDoc(project.id, 'documents', 'doc', {
        name: file.name.slice(0, 240),
        category: uploadCategory,
        fileType: (file.type || lower.split('.').pop() || 'file').slice(0, 60),
        fileSize: file.size,
        extractedSummary: summary,
      });
      setNotice(`Added "${file.name}" to the project library.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save document metadata.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  const filtered = documents.filter((d) => {
    const matchCat = categoryFilter === 'All' || d.category === categoryFilter;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q || d.name.toLowerCase().includes(q) || d.extractedSummary.toLowerCase().includes(q) || d.category.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Document Library"
        description="Project-isolated repository for research notes, formatting references, literature excerpts, and testing evidence."
        actions={
          <div className="flex items-center gap-2">
            <select
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value as DocumentCategory)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              accept=".txt,.md,.csv,.json,.sql,.pdf,.docx,.zip"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFileUpload(f);
              }}
            />
            <PrimaryButton onClick={() => fileRef.current?.click()} disabled={uploading}>
              <Upload className="w-4 h-4" />
              {uploading ? 'Adding...' : 'Upload document'}
            </PrimaryButton>
          </div>
        }
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <Banner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-sm flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search library documents..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['All', ...CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                categoryFilter === cat ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No documents match your view"
          description="Upload research notes, SQL schemas, PDFs, or testing reports to organize evidence inside this project."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-6 py-2.5">File Name</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Size</th>
                  <th className="px-4 py-2.5">Uploaded</th>
                  <th className="px-6 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/60">
                    <td className="px-6 py-3 font-medium text-slate-900">{doc.name}</td>
                    <td className="px-4 py-3 text-slate-600">{doc.category}</td>
                    <td className="px-4 py-3 text-slate-500 tabular-nums text-xs">{formatBytes(doc.fileSize)}</td>
                    <td className="px-4 py-3 text-slate-500 tabular-nums text-xs">{formatTimestamp(doc.createdAt)}</td>
                    <td className="px-6 py-3 text-right whitespace-nowrap">
                      <button type="button" onClick={() => setPreviewDoc(doc)} className="p-1.5 text-slate-500 hover:text-indigo-700 cursor-pointer" aria-label="Preview document">
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteSubDoc(project.id, 'documents', doc.id);
                          await onRefresh();
                        }}
                        className="p-1.5 text-slate-500 hover:text-rose-700 cursor-pointer ml-1"
                        aria-label="Delete document"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={!!previewDoc} title={previewDoc?.name ?? 'Document preview'} onClose={() => setPreviewDoc(null)} maxWidth="max-w-2xl">
        {previewDoc && (
          <div className="space-y-3">
            <div className="text-xs text-slate-500">
              {previewDoc.category} · {previewDoc.fileType} · {formatBytes(previewDoc.fileSize)}
            </div>
            <pre className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 whitespace-pre-wrap max-h-[55vh] overflow-y-auto font-mono leading-relaxed">
              {previewDoc.extractedSummary || 'No text preview available.'}
            </pre>
          </div>
        )}
      </Modal>
    </div>
  );
}
