import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { LogOut, Menu } from 'lucide-react';
import { auth } from './lib/firebase';
import {
  ensureUserProfile,
  listAiSuggestions,
  listChapters,
  listConsistencyChecks,
  listDefenseSessions,
  listDocuments,
  listEvaluations,
  listFigurePrompts,
  listFormatProfiles,
  listProjects,
  listReferences,
  listRevisions,
  listSystemProfiles,
  listTasks,
  listWritingProfiles,
} from './lib/firestoreService';
import type {
  AiSuggestion,
  Chapter,
  CitationReference,
  ConsistencyCheck,
  DefenseSession,
  EvaluationSnapshot,
  FigurePrompt,
  FormatProfile,
  ImprovementTask,
  LibraryDocument,
  ModuleId,
  ResearchProject,
  Revision,
  SystemProfile,
  UserProfile,
  WritingProfile,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthView } from './components/AuthView';
import { Sidebar } from './components/Sidebar';
import { DashboardModule } from './components/DashboardModule';
import { ProjectsModule } from './components/ProjectsModule';
import { ManuscriptEditorModule } from './components/ManuscriptEditorModule';
import { DocumentLibraryModule } from './components/DocumentLibraryModule';
import { ZipAnalyzerModule } from './components/ZipAnalyzerModule';
import { PdfFormatAnalyzerModule } from './components/PdfFormatAnalyzerModule';
import { ConsistencyCheckerModule } from './components/ConsistencyCheckerModule';
import { AiWritingAssistantModule } from './components/AiWritingAssistantModule';
import { WritingStyleSelectorModule } from './components/WritingStyleSelectorModule';
import { WritingStyleAnalyzerModule } from './components/WritingStyleAnalyzerModule';
import { EvaluationDashboardModule } from './components/EvaluationDashboardModule';
import { DefenseReadinessModule } from './components/DefenseReadinessModule';
import { DefenseSimulatorModule } from './components/DefenseSimulatorModule';
import { FigurePromptGeneratorModule } from './components/FigurePromptGeneratorModule';
import { ImprovementTrackerModule } from './components/ImprovementTrackerModule';
import { CitationsManagerModule } from './components/CitationsManagerModule';
import { VersionHistoryModule } from './components/VersionHistoryModule';
import { ReportsExportModule } from './components/ReportsExportModule';
import { ProjectSettingsModule } from './components/ProjectSettingsModule';
import { Banner } from './components/ui/Primitives';

const MODULE_LABELS: Record<ModuleId, string> = {
  dashboard: 'Dashboard',
  projects: 'Research Projects',
  editor: 'Manuscript Editor',
  library: 'Document Library',
  'zip-analyzer': 'ZIP System Analyzer',
  'pdf-analyzer': 'PDF Format Analyzer',
  consistency: 'Consistency Checker',
  'writing-assistant': 'AI Writing Assistant',
  'style-selector': 'Writing Style Selector',
  'style-analyzer': 'Writing Style Analyzer',
  evaluation: 'Evaluation Dashboard',
  'defense-readiness': 'Defense Readiness',
  'defense-simulator': 'AI Defense Simulator',
  'figure-prompts': 'Figure Prompt Generator',
  tracker: 'Improvement Tracker',
  citations: 'References & Citations',
  history: 'Version History',
  reports: 'Reports & Export',
  settings: 'Project Settings',
};

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [projects, setProjects] = useState<ResearchProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState('');

  // Project-isolated subcollection states
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [documents, setDocuments] = useState<LibraryDocument[]>([]);
  const [systemProfiles, setSystemProfiles] = useState<SystemProfile[]>([]);
  const [formatProfiles, setFormatProfiles] = useState<FormatProfile[]>([]);
  const [consistencyChecks, setConsistencyChecks] = useState<ConsistencyCheck[]>([]);
  const [evaluations, setEvaluations] = useState<EvaluationSnapshot[]>([]);
  const [writingProfiles, setWritingProfiles] = useState<WritingProfile[]>([]);
  const [aiSuggestions, setAiSuggestions] = useState<AiSuggestion[]>([]);
  const [defenseSessions, setDefenseSessions] = useState<DefenseSession[]>([]);
  const [figurePrompts, setFigurePrompts] = useState<FigurePrompt[]>([]);
  const [tasks, setTasks] = useState<ImprovementTask[]>([]);
  const [references, setReferences] = useState<CitationReference[]>([]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const prof = await ensureUserProfile(
            nextUser.email ?? 'researcher@example.com',
            nextUser.displayName ?? nextUser.email?.split('@')[0] ?? 'Researcher',
          );
          setUserProfile(prof);
        } catch (err) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load user profile.');
        }
      } else {
        setUserProfile(null);
        setProjects([]);
        setActiveProjectId(null);
      }
    });
    return unsub;
  }, []);

  const refreshProjects = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoadingProjects(true);
    setLoadError('');
    try {
      const list = await listProjects();
      setProjects(list);
      setActiveProjectId((prev) => {
        if (prev && list.some((p) => p.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load projects.');
    } finally {
      setLoadingProjects(false);
    }
  }, []);

  const refreshProjectData = useCallback(async (projectId: string | null) => {
    if (!auth.currentUser || !projectId) {
      setChapters([]);
      setRevisions([]);
      setDocuments([]);
      setSystemProfiles([]);
      setFormatProfiles([]);
      setConsistencyChecks([]);
      setEvaluations([]);
      setWritingProfiles([]);
      setAiSuggestions([]);
      setDefenseSessions([]);
      setFigurePrompts([]);
      setTasks([]);
      setReferences([]);
      return;
    }

    setLoadingData(true);
    setLoadError('');
    try {
      const [
        ch,
        rev,
        docs,
        sys,
        fmt,
        chk,
        ev,
        wp,
        sug,
        def,
        fig,
        tsk,
        ref,
      ] = await Promise.all([
        listChapters(projectId),
        listRevisions(projectId),
        listDocuments(projectId),
        listSystemProfiles(projectId),
        listFormatProfiles(projectId),
        listConsistencyChecks(projectId),
        listEvaluations(projectId),
        listWritingProfiles(projectId),
        listAiSuggestions(projectId),
        listDefenseSessions(projectId),
        listFigurePrompts(projectId),
        listTasks(projectId),
        listReferences(projectId),
      ]);

      setChapters(ch);
      setRevisions(rev);
      setDocuments(docs);
      setSystemProfiles(sys);
      setFormatProfiles(fmt);
      setConsistencyChecks(chk);
      setEvaluations(ev);
      setWritingProfiles(wp);
      setAiSuggestions(sug);
      setDefenseSessions(def);
      setFigurePrompts(fig);
      setTasks(tsk);
      setReferences(ref);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load project workspace data.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && user) {
      void refreshProjects();
    }
  }, [authReady, user?.uid, refreshProjects]);

  useEffect(() => {
    if (authReady && user) {
      void refreshProjectData(activeProjectId);
    }
  }, [authReady, user?.uid, activeProjectId, refreshProjectData]);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  const refreshAll = useCallback(async () => {
    await refreshProjects();
    if (activeProjectId) {
      await refreshProjectData(activeProjectId);
    }
  }, [refreshProjects, refreshProjectData, activeProjectId]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm text-slate-500">Loading workspace...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthView />;
  }

  const renderModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return (
          <DashboardModule
            project={activeProject}
            projects={projects}
            chapters={chapters}
            systemProfiles={systemProfiles}
            formatProfiles={formatProfiles}
            consistencyChecks={consistencyChecks}
            evaluations={evaluations}
            tasks={tasks}
            references={references}
            defenseSessions={defenseSessions}
            onNavigate={setActiveModule}
          />
        );
      case 'projects':
        return (
          <ProjectsModule
            projects={projects}
            activeProjectId={activeProjectId}
            onSelectProject={(id) => {
              setActiveProjectId(id);
              setActiveModule('dashboard');
            }}
            onRefresh={refreshProjects}
          />
        );
      case 'editor':
        return (
          <ManuscriptEditorModule
            project={activeProject}
            chapters={chapters}
            writingProfiles={writingProfiles}
            authorName={userProfile?.displayName || user.displayName || 'Researcher'}
            onRefresh={refreshAll}
            onOpenStyleStudio={() => setActiveModule('style-selector')}
          />
        );
      case 'library':
        return <DocumentLibraryModule project={activeProject} documents={documents} onRefresh={() => refreshProjectData(activeProjectId)} />;
      case 'zip-analyzer':
        return <ZipAnalyzerModule project={activeProject} systemProfiles={systemProfiles} onRefresh={() => refreshProjectData(activeProjectId)} />;
      case 'pdf-analyzer':
        return <PdfFormatAnalyzerModule project={activeProject} chapters={chapters} formatProfiles={formatProfiles} onRefresh={() => refreshProjectData(activeProjectId)} />;
      case 'consistency':
        return (
          <ConsistencyCheckerModule
            project={activeProject}
            chapters={chapters}
            systemProfiles={systemProfiles}
            references={references}
            consistencyChecks={consistencyChecks}
            onRefresh={() => refreshProjectData(activeProjectId)}
          />
        );
      case 'writing-assistant':
        return (
          <AiWritingAssistantModule
            project={activeProject}
            chapters={chapters}
            writingProfiles={writingProfiles}
            suggestions={aiSuggestions}
            onRefresh={() => refreshProjectData(activeProjectId)}
          />
        );
      case 'style-selector':
        return (
          <WritingStyleSelectorModule
            project={activeProject}
            writingProfiles={writingProfiles}
            onRefresh={refreshAll}
          />
        );
      case 'style-analyzer':
        return (
          <WritingStyleAnalyzerModule
            project={activeProject}
            chapters={chapters}
            writingProfiles={writingProfiles}
          />
        );
      case 'evaluation':
        return (
          <EvaluationDashboardModule
            project={activeProject}
            chapters={chapters}
            systemProfiles={systemProfiles}
            formatProfiles={formatProfiles}
            consistencyChecks={consistencyChecks}
            evaluations={evaluations}
            tasks={tasks}
            references={references}
            onRefresh={() => refreshProjectData(activeProjectId)}
          />
        );
      case 'defense-readiness':
        return (
          <DefenseReadinessModule
            project={activeProject}
            chapters={chapters}
            systemProfiles={systemProfiles}
            formatProfiles={formatProfiles}
            consistencyChecks={consistencyChecks}
            tasks={tasks}
            references={references}
            defenseSessions={defenseSessions}
            onNavigate={setActiveModule}
          />
        );
      case 'defense-simulator':
        return (
          <DefenseSimulatorModule
            project={activeProject}
            chapters={chapters}
            systemProfiles={systemProfiles}
            sessions={defenseSessions}
            onRefresh={() => refreshProjectData(activeProjectId)}
          />
        );
      case 'figure-prompts':
        return (
          <FigurePromptGeneratorModule
            project={activeProject}
            systemProfiles={systemProfiles}
            figurePrompts={figurePrompts}
            onRefresh={() => refreshProjectData(activeProjectId)}
          />
        );
      case 'tracker':
        return <ImprovementTrackerModule project={activeProject} tasks={tasks} onRefresh={() => refreshProjectData(activeProjectId)} />;
      case 'citations':
        return <CitationsManagerModule project={activeProject} references={references} onRefresh={() => refreshProjectData(activeProjectId)} />;
      case 'history':
        return <VersionHistoryModule project={activeProject} chapters={chapters} revisions={revisions} onRefresh={() => refreshProjectData(activeProjectId)} />;
      case 'reports':
        return (
          <ReportsExportModule
            project={activeProject}
            chapters={chapters}
            references={references}
            evaluations={evaluations}
            consistencyChecks={consistencyChecks}
            systemProfiles={systemProfiles}
            formatProfiles={formatProfiles}
            tasks={tasks}
            figurePrompts={figurePrompts}
          />
        );
      case 'settings':
        return (
          <ProjectSettingsModule
            project={activeProject}
            userProfile={userProfile}
            writingProfiles={writingProfiles}
            onRefresh={refreshAll}
            onUserProfileUpdated={setUserProfile}
          />
        );
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      <Sidebar
        active={activeModule}
        onSelect={setActiveModule}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean single-row top workspace header */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-1.5 text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">Workspace</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-medium text-slate-900 truncate whitespace-nowrap">
                {MODULE_LABELS[activeModule]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {projects.length > 0 && (
              <select
                value={activeProjectId ?? ''}
                onChange={(e) => setActiveProjectId(e.target.value)}
                aria-label="Switch active project"
                className="max-w-[180px] sm:max-w-[260px] px-2.5 py-1.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-800 truncate"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            )}

            <span className="hidden md:inline text-xs text-slate-500 truncate max-w-[160px] whitespace-nowrap">
              {userProfile?.displayName || user.email}
            </span>

            <button
              type="button"
              onClick={() => void signOut(auth)}
              title="Sign out"
              aria-label="Sign out"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-7 max-w-[1360px] w-full mx-auto">
          {loadError && <Banner tone="error" message={loadError} onDismiss={() => setLoadError('')} />}
          {(loadingProjects || loadingData) && (
            <div className="text-xs text-slate-500 mb-3">Synchronizing project workspace...</div>
          )}
          {renderModule()}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
