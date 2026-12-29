import { useEffect, useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { updateProject, updateUserProfile } from '../lib/firestoreService';
import type { CitationStyle, ProjectStatus, ResearchProject, UserProfile, WritingProfile } from '../types';
import { Banner, EmptyState, PrimaryButton, SectionHeader } from './ui/Primitives';

const CITATIONS: CitationStyle[] = ['APA 7', 'IEEE', 'MLA', 'Chicago', 'Custom'];
const STATUSES: ProjectStatus[] = ['Drafting', 'Under Review', 'Revision', 'Defense Ready', 'Completed'];

export function ProjectSettingsModule({
  project,
  userProfile,
  writingProfiles,
  onRefresh,
  onUserProfileUpdated,
}: {
  project: ResearchProject | null;
  userProfile: UserProfile | null;
  writingProfiles: WritingProfile[];
  onRefresh: () => Promise<void>;
  onUserProfileUpdated: (p: UserProfile) => void;
}) {
  const [projForm, setProjForm] = useState({
    title: project?.title ?? '',
    subtitle: project?.subtitle ?? '',
    institution: project?.institution ?? '',
    degreeProgram: project?.degreeProgram ?? '',
    adviser: project?.adviser ?? '',
    academicYear: project?.academicYear ?? '',
    status: (project?.status ?? 'Drafting') as ProjectStatus,
    citationStyle: (project?.citationStyle ?? 'APA 7') as CitationStyle,
    customCitationNote: project?.customCitationNote ?? '',
    defaultWritingProfileId: project?.defaultWritingProfileId ?? '',
    targetWordCount: project?.targetWordCount ?? 15000,
    abstract: project?.abstract ?? '',
    problemStatement: project?.problemStatement ?? '',
    objectives: project?.objectives ?? '',
    scopeAndLimitations: project?.scopeAndLimitations ?? '',
  });

  const [acctForm, setAcctForm] = useState({
    displayName: userProfile?.displayName ?? '',
    institution: userProfile?.institution ?? '',
    department: userProfile?.department ?? '',
    defaultCitationStyle: (userProfile?.defaultCitationStyle ?? 'APA 7') as CitationStyle,
  });

  const [savingProj, setSavingProj] = useState(false);
  const [savingAcct, setSavingAcct] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (project) {
      setProjForm({
        title: project.title,
        subtitle: project.subtitle ?? '',
        institution: project.institution,
        degreeProgram: project.degreeProgram,
        adviser: project.adviser ?? '',
        academicYear: project.academicYear ?? '',
        status: project.status,
        citationStyle: project.citationStyle,
        customCitationNote: project.customCitationNote ?? '',
        defaultWritingProfileId: project.defaultWritingProfileId ?? '',
        targetWordCount: project.targetWordCount ?? 15000,
        abstract: project.abstract ?? '',
        problemStatement: project.problemStatement ?? '',
        objectives: project.objectives ?? '',
        scopeAndLimitations: project.scopeAndLimitations ?? '',
      });
    }
  }, [project?.id]);

  async function saveProj(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!project) return;
    setSavingProj(true);
    setError('');
    try {
      await updateProject(project.id, projForm);
      setNotice('Project settings saved.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save project settings.');
    } finally {
      setSavingProj(false);
    }
  }

  async function saveAcct(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!userProfile) return;
    setSavingAcct(true);
    setError('');
    try {
      await updateUserProfile(acctForm);
      onUserProfileUpdated({ ...userProfile, ...acctForm });
      setNotice('Researcher profile updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSavingAcct(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Project Settings"
        description="Configure research context, core objectives used by the Consistency Checker, citation defaults, and your researcher profile."
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <Banner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      {!project ? (
        <EmptyState
          title="No active project selected"
          description="Create or select a research project to configure its metadata, objectives, and defaults."
        />
      ) : (
        <form onSubmit={saveProj} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <h2 className="text-sm font-semibold text-slate-900">Active project configuration</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Project title</label>
              <input type="text" required value={projForm.title} onChange={(e) => setProjForm({ ...projForm, title: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subtitle</label>
              <input type="text" value={projForm.subtitle} onChange={(e) => setProjForm({ ...projForm, subtitle: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select value={projForm.status} onChange={(e) => setProjForm({ ...projForm, status: e.target.value as ProjectStatus })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Citation style</label>
              <select value={projForm.citationStyle} onChange={(e) => setProjForm({ ...projForm, citationStyle: e.target.value as CitationStyle })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {CITATIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Project-wide default writing style</label>
              <select value={projForm.defaultWritingProfileId} onChange={(e) => setProjForm({ ...projForm, defaultWritingProfileId: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {writingProfiles.map((wp) => <option key={wp.id} value={wp.id}>{wp.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target word count</label>
              <input type="number" min={500} max={500000} value={projForm.targetWordCount} onChange={(e) => setProjForm({ ...projForm, targetWordCount: Number(e.target.value) || 15000 })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Abstract</label>
              <textarea rows={3} value={projForm.abstract} onChange={(e) => setProjForm({ ...projForm, abstract: e.target.value })} className="w-full p-3 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Research problem statement</label>
              <textarea rows={2} value={projForm.problemStatement} onChange={(e) => setProjForm({ ...projForm, problemStatement: e.target.value })} className="w-full p-3 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Research objectives (used by Consistency Checker)</label>
              <textarea rows={3} value={projForm.objectives} onChange={(e) => setProjForm({ ...projForm, objectives: e.target.value })} className="w-full p-3 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Scope and limitations</label>
              <textarea rows={2} value={projForm.scopeAndLimitations} onChange={(e) => setProjForm({ ...projForm, scopeAndLimitations: e.target.value })} className="w-full p-3 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>

          <div className="flex justify-end">
            <PrimaryButton type="submit" disabled={savingProj}>
              <Save className="w-4 h-4" />
              {savingProj ? 'Saving...' : 'Save project settings'}
            </PrimaryButton>
          </div>
        </form>
      )}

      {userProfile && (
        <form onSubmit={saveAcct} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Researcher account profile</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Display name</label>
              <input type="text" required value={acctForm.displayName} onChange={(e) => setAcctForm({ ...acctForm, displayName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Account email</label>
              <input type="text" disabled value={userProfile.email} className="w-full px-3 py-2 text-sm border border-slate-200 bg-slate-50 text-slate-500 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Institution</label>
              <input type="text" value={acctForm.institution} onChange={(e) => setAcctForm({ ...acctForm, institution: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
              <input type="text" value={acctForm.department} onChange={(e) => setAcctForm({ ...acctForm, department: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>
          <div className="flex justify-end">
            <PrimaryButton type="submit" disabled={savingAcct}>
              <Save className="w-4 h-4" />
              {savingAcct ? 'Updating...' : 'Save profile'}
            </PrimaryButton>
          </div>
        </form>
      )}
    </div>
  );
}
