import { useState, type FormEvent } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { createSubDoc, deleteSubDoc, updateSubDoc } from '../lib/firestoreService';
import { TASK_STATUSES, type ImprovementTask, type ResearchProject, type Severity, type TaskStatus } from '../types';
import { Banner, EmptyState, Modal, PrimaryButton, SecondaryButton, SectionHeader, StatusText, getSeverityTone } from './ui/Primitives';

export function ImprovementTrackerModule({
  project,
  tasks,
  onRefresh,
}: {
  project: ResearchProject | null;
  tasks: ImprovementTask[];
  onRefresh: () => Promise<void>;
}) {
  const [statusFilter, setStatusFilter] = useState<'All' | TaskStatus>('All');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [form, setForm] = useState({
    title: '',
    description: '',
    chapter: 'Chapter 1',
    category: 'Technical Accuracy',
    severity: 'Medium' as Severity,
    evidence: '',
  });

  if (!project) {
    return (
      <EmptyState
        title="Select a project to manage improvements"
        description="Track every manuscript fix across Pending, In Progress, For Review, Resolved, and Verified stages."
      />
    );
  }

  async function handleCreate(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!project || !form.title.trim()) return;
    setError('');
    try {
      await createSubDoc(project.id, 'tasks', 'task', {
        title: form.title.trim().slice(0, 240),
        description: form.description.trim().slice(0, 3800),
        chapter: form.chapter,
        category: form.category,
        severity: form.severity,
        status: 'Pending',
        sourceModule: 'Manual Entry',
        evidence: form.evidence.trim().slice(0, 1900),
      });
      setForm({ title: '', description: '', chapter: 'Chapter 1', category: 'Technical Accuracy', severity: 'Medium', evidence: '' });
      setModalOpen(false);
      setNotice('Added improvement task.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create task.');
    }
  }

  async function handleStatusChange(taskId: string, status: TaskStatus): Promise<void> {
    if (!project) return;
    try {
      await updateSubDoc(project.id, 'tasks', taskId, { status });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update task status.');
    }
  }

  const filtered = tasks.filter((t) => {
    const matchStatus = statusFilter === 'All' || t.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchQ = !q || t.title.toLowerCase().includes(q) || t.chapter.toLowerCase().includes(q) || t.category.toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Improvement Tracker"
        description="Track revision items from consistency checks, formatting reviews, and adviser feedback through final verification."
        actions={
          <PrimaryButton onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4" />
            Add task
          </PrimaryButton>
        }
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <Banner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      {/* Status breakdown strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-xs flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter tasks..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['All', ...TASK_STATUSES] as const).map((st) => {
            const count = st === 'All' ? tasks.length : tasks.filter((t) => t.status === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer tabular-nums ${
                  statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No improvement tasks in this view"
          description="Add a manual revision task or push findings directly from the Consistency Checker and PDF Format Analyzer."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-6 py-2.5">Task & Evidence</th>
                  <th className="px-4 py-2.5">Chapter</th>
                  <th className="px-4 py-2.5">Severity</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-6 py-2.5 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((t) => (
                  <tr key={t.id} className="align-top hover:bg-slate-50/50">
                    <td className="px-6 py-3.5 max-w-md">
                      <div className="font-medium text-slate-900">{t.title}</div>
                      {t.description && <div className="text-xs text-slate-600 mt-0.5 line-clamp-2">{t.description}</div>}
                      <div className="text-[11px] text-slate-400 mt-1">Source: {t.sourceModule}{t.evidence ? ` · ${t.evidence}` : ''}</div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">{t.chapter}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <StatusText label={t.severity} tone={getSeverityTone(t.severity)} />
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <select
                        value={t.status}
                        onChange={(e) => handleStatusChange(t.id, e.target.value as TaskStatus)}
                        className="px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white text-slate-800"
                      >
                        {TASK_STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteSubDoc(project.id, 'tasks', t.id);
                          await onRefresh();
                        }}
                        className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                        aria-label="Delete task"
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

      <Modal open={modalOpen} title="Add improvement task" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Title *</label>
            <input type="text" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g., Align Chapter 3 ERD with users table schema" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Chapter</label>
              <select value={form.chapter} onChange={(e) => setForm({ ...form, chapter: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {['Preliminary Pages', 'Chapter 1', 'Chapter 2', 'Chapter 3', 'Chapter 4', 'Chapter 5', 'References', 'Appendices'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <input type="text" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Severity</label>
              <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value as Severity })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {(['Low', 'Medium', 'High', 'Critical'] as Severity[]).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Supporting evidence / file path</label>
            <input type="text" value={form.evidence} onChange={(e) => setForm({ ...form, evidence: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-200">
            <SecondaryButton onClick={() => setModalOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Add task</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
