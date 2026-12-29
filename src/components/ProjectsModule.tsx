import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { createProject, deleteProject, formatTimestamp, updateProject } from '../lib/firestoreService';
import type { CitationStyle, ProjectStatus, ResearchProject, ResearchType } from '../types';
import { Banner, EmptyState, Modal, PrimaryButton, SecondaryButton, SectionHeader, StatusText } from './ui/Primitives';

const RESEARCH_TYPES: ResearchType[] = [
  'Capstone Project',
  'Undergraduate Thesis',
  "Master's Thesis",
  'Dissertation',
  'Technical Paper',
];

const PROJECT_STATUSES: ProjectStatus[] = [
  'Drafting',
  'Under Review',
  'Revision',
  'Defense Ready',
  'Completed',
];

const CITATION_STYLES: CitationStyle[] = ['APA 7', 'IEEE', 'MLA', 'Chicago', 'Custom'];

export function ProjectsModule({
  projects,
  activeProjectId,
  onSelectProject,
  onRefresh,
}: {
  projects: ResearchProject[];
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  onRefresh: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ResearchProject | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<ResearchProject | null>(null);

  const [form, setForm] = useState({
    title: '',
    subtitle: '',
    researchType: 'Capstone Project' as ResearchType,
    degreeProgram: '',
    institution: '',
    adviser: '',
    academicYear: '2026-2027',
    status: 'Drafting' as ProjectStatus,
    citationStyle: 'APA 7' as CitationStyle,
    targetWordCount: 15000,
  });

  function openCreate(): void {
    setEditing(null);
    setForm({
      title: '',
      subtitle: '',
      researchType: 'Capstone Project',
      degreeProgram: '',
      institution: '',
      adviser: '',
      academicYear: '2026-2027',
      status: 'Drafting',
      citationStyle: 'APA 7',
      targetWordCount: 15000,
    });
    setModalOpen(true);
  }

  function openEdit(project: ResearchProject): void {
    setEditing(project);
    setForm({
      title: project.title,
      subtitle: project.subtitle ?? '',
      researchType: project.researchType,
      degreeProgram: project.degreeProgram,
      institution: project.institution,
      adviser: project.adviser ?? '',
      academicYear: project.academicYear ?? '',
      status: project.status,
      citationStyle: project.citationStyle,
      targetWordCount: project.targetWordCount ?? 15000,
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (form.title.trim().length < 2) {
      setError('Please enter a project title of at least 2 characters.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (editing) {
        await updateProject(editing.id, form);
        setNotice(`Updated "${form.title.trim()}".`);
      } else {
        const created = await createProject(form);
        onSelectProject(created.id);
        setNotice(`Created "${form.title.trim()}" with 5 manuscript chapters and 5 writing style presets.`);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save project.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(): Promise<void> {
    if (!confirmDelete) return;
    setSaving(true);
    setError('');
    try {
      await deleteProject(confirmDelete.id);
      setNotice(`Deleted "${confirmDelete.title}".`);
      setConfirmDelete(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete project.');
    } finally {
      setSaving(false);
    }
  }

  const filtered = projects.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.degreeProgram.toLowerCase().includes(q) ||
      p.institution.toLowerCase().includes(q) ||
      p.researchType.toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <SectionHeader
        title="Research Projects"
        description="Manage isolated thesis, capstone, and technical paper workspaces. Only your authenticated account can access these projects."
        actions={
          <PrimaryButton onClick={openCreate}>
            <Plus className="w-4 h-4" />
            New project
          </PrimaryButton>
        }
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <Banner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      {projects.length > 0 && (
        <div className="mb-4 max-w-md relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by title, program, or institution..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>
      )}

      {projects.length === 0 ? (
        <EmptyState
          title="No projects yet"
          description="Create your first research project to automatically initialize Chapters 1–5, writing style presets, and isolated verification tools."
          action={
            <PrimaryButton onClick={openCreate}>
              <Plus className="w-4 h-4" />
              Create first project
            </PrimaryButton>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-6 py-3">Project Title</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Citation</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const isActive = p.id === activeProjectId;
                  return (
                    <tr key={p.id} className={isActive ? 'bg-indigo-50/40' : 'hover:bg-slate-50/60'}>
                      <td className="px-6 py-3.5 max-w-md">
                        <button
                          type="button"
                          onClick={() => onSelectProject(p.id)}
                          className="text-left group cursor-pointer"
                        >
                          <div className="font-semibold text-slate-900 group-hover:text-indigo-700">
                            {p.title}
                            {isActive && <span className="ml-2 text-xs font-medium text-indigo-600">Active</span>}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 truncate">
                            {p.degreeProgram || 'Program not set'} · {p.institution || 'Institution not set'}
                          </div>
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">{p.researchType}</td>
                      <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">{p.citationStyle}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <StatusText
                          label={p.status}
                          tone={p.status === 'Defense Ready' || p.status === 'Completed' ? 'success' : p.status === 'Revision' ? 'warning' : 'accent'}
                        />
                      </td>
                      <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap text-xs tabular-nums">
                        {formatTimestamp(p.updatedAt)}
                      </td>
                      <td className="px-6 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {!isActive && (
                            <button
                              type="button"
                              onClick={() => onSelectProject(p.id)}
                              className="px-2.5 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 rounded-md cursor-pointer"
                            >
                              Open
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            aria-label={`Edit ${p.title}`}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(p)}
                            aria-label={`Delete ${p.title}`}
                            className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Edit research project' : 'Create research project'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Research title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Automated Campus Inventory Management System with Barcode Verification"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Subtitle (optional)</label>
            <input
              type="text"
              value={form.subtitle}
              onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
              placeholder="Short study focus or subtitle"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Research type</label>
              <select
                value={form.researchType}
                onChange={(e) => setForm({ ...form, researchType: e.target.value as ResearchType })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {RESEARCH_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Citation style</label>
              <select
                value={form.citationStyle}
                onChange={(e) => setForm({ ...form, citationStyle: e.target.value as CitationStyle })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {CITATION_STYLES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Degree program</label>
              <input
                type="text"
                value={form.degreeProgram}
                onChange={(e) => setForm({ ...form, degreeProgram: e.target.value })}
                placeholder="e.g., BS Computer Science"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Institution</label>
              <input
                type="text"
                value={form.institution}
                onChange={(e) => setForm({ ...form, institution: e.target.value })}
                placeholder="University or College"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Adviser</label>
              <input
                type="text"
                value={form.adviser}
                onChange={(e) => setForm({ ...form, adviser: e.target.value })}
                placeholder="Name"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Academic year</label>
              <input
                type="text"
                value={form.academicYear}
                onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                placeholder="2026-2027"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target words</label>
              <input
                type="number"
                min={500}
                max={500000}
                value={form.targetWordCount}
                onChange={(e) => setForm({ ...form, targetWordCount: Number(e.target.value) || 15000 })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
          </div>

          {editing && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Project status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
            <SecondaryButton onClick={() => setModalOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save changes' : 'Create project'}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal open={!!confirmDelete} title="Delete project" onClose={() => setConfirmDelete(null)} maxWidth="max-w-md">
        <p className="text-sm text-slate-600 leading-relaxed">
          Are you sure you want to delete <strong className="text-slate-900">{confirmDelete?.title}</strong>? This removes the project record from your workspace.
        </p>
        <div className="flex justify-end gap-2.5 mt-6">
          <SecondaryButton onClick={() => setConfirmDelete(null)}>Cancel</SecondaryButton>
          <button
            type="button"
            onClick={handleDelete}
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Deleting...' : 'Delete project'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
