import { useEffect, useRef, useState } from 'react';
import { FileArchive, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { apiPostJson } from '../lib/api';
import { inspectZipFileInBrowser, type ClientZipInspectionResult } from '../lib/zipClientInspector';
import { createSubDoc, deleteSubDoc, formatTimestamp } from '../lib/firestoreService';
import type { ResearchProject, SystemProfile } from '../types';
import { Banner, EmptyState, PrimaryButton, SectionHeader, StatusText, getSeverityTone } from './ui/Primitives';

export function ZipAnalyzerModule({
  project,
  systemProfiles,
  onRefresh,
}: {
  project: ResearchProject | null;
  systemProfiles: SystemProfile[];
  onRefresh: () => Promise<void>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressStage, setProgressStage] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [livePreview, setLivePreview] = useState<ClientZipInspectionResult | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedId, setSelectedId] = useState<string>(systemProfiles[0]?.id ?? '');

  useEffect(() => {
    if (!busy) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [busy]);

  if (!project) {
    return (
      <EmptyState
        title="Select a project to analyze source code"
        description="Upload your actual software project ZIP archive to generate an evidence-backed System Knowledge Profile."
      />
    );
  }

  const activeProfile = systemProfiles.find((p) => p.id === selectedId) ?? systemProfiles[0] ?? null;

  async function handleUpload(file: File): Promise<void> {
    if (!project) return;
    if (!file.name.toLowerCase().endsWith('.zip')) {
      setError('Please select a valid .zip archive.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');
    setLivePreview(null);
    setProgressPct(5);
    setProgressStage('Reading archive locally without executing code...');

    try {
      const inspection = await inspectZipFileInBrowser(file, (stage, pct) => {
        setProgressStage(stage);
        setProgressPct(pct);
      });

      if (inspection.fileCount === 0) {
        throw new Error('The uploaded ZIP archive contains no readable project files.');
      }

      setLivePreview(inspection);
      setProgressPct(80);
      setProgressStage(
        `Archive parsed locally (${inspection.fileCount.toLocaleString()} project files). Generating AI System Knowledge Profile...`,
      );

      const result = await apiPostJson<Omit<SystemProfile, 'id' | 'ownerId' | 'projectId'>>(
        '/api/analyze/zip-evidence',
        {
          archiveName: inspection.archiveName.slice(0, 240),
          fileCount: inspection.fileCount,
          totalSizeBytes: inspection.totalSizeBytes,
          skippedSecurityCount: inspection.skippedSecurityCount,
          languages: inspection.languages,
          configAndDeployFiles: inspection.configAndDeployFiles,
          directorySample: inspection.directorySample,
          dependencySnippets: inspection.dependencySnippets,
          sqlAndSchemaSnippets: inspection.sqlAndSchemaSnippets,
          routeAndControllerSnippets: inspection.routeAndControllerSnippets,
          authAndRoleSnippets: inspection.authAndRoleSnippets,
        },
      );

      setProgressPct(95);
      setProgressStage('Saving System Knowledge Profile...');

      const saved = await createSubDoc<SystemProfile>(project.id, 'systemProfiles', 'sys', {
        archiveName: String(result.archiveName || file.name).slice(0, 240),
        fileCount: Number(result.fileCount || 0),
        totalSizeBytes: Number(result.totalSizeBytes || 0),
        languages: (result.languages ?? []).slice(0, 50),
        frameworks: (result.frameworks ?? []).slice(0, 50),
        dependencies: (result.dependencies ?? []).slice(0, 120),
        modules: (result.modules ?? []).slice(0, 100),
        databaseTables: (result.databaseTables ?? []).slice(0, 100),
        apiEndpoints: (result.apiEndpoints ?? []).slice(0, 120),
        authSummary: String(result.authSummary ?? '').slice(0, 7500),
        rolesSummary: String(result.rolesSummary ?? '').slice(0, 7500),
        workflows: (result.workflows ?? []).slice(0, 60),
        features: (result.features ?? []).slice(0, 120),
        architectureNotes: String(result.architectureNotes ?? '').slice(0, 11500),
      });

      setProgressPct(100);
      setSelectedId(saved.id);
      setLivePreview(null);
      setNotice(`Analyzed "${file.name}" (${result.fileCount.toLocaleString()} project files inspected). System Knowledge Profile saved.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ZIP analysis failed.');
    } finally {
      setBusy(false);
      setProgressPct(0);
      setProgressStage('');
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Large ZIP System Analyzer"
        description="Inspects source code locally in your browser (skipping node_modules, vendor, and binaries) before building a verified System Knowledge Profile. Uploaded code is never executed."
        actions={
          <>
            <input
              ref={inputRef}
              type="file"
              accept=".zip"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUpload(f);
              }}
            />
            <PrimaryButton onClick={() => inputRef.current?.click()} disabled={busy}>
              <Upload className="w-4 h-4" />
              {busy ? 'Analyzing ZIP...' : 'Upload project ZIP'}
            </PrimaryButton>
          </>
        }
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <Banner tone="success" message={notice} onDismiss={() => setNotice('')} />}
      {busy && (
        <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-5 space-y-3 text-sm text-indigo-900">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <FileArchive className="w-5 h-5 text-indigo-600 shrink-0" />
              <div className="min-w-0">
                <div className="font-medium">Static archive inspection & analysis</div>
                <div className="text-xs text-indigo-700 mt-0.5 truncate">{progressStage}</div>
              </div>
            </div>
            <span className="text-xs font-medium text-indigo-700 tabular-nums shrink-0">
              {progressPct}% · {elapsedSec}s
            </span>
          </div>
          <div className="w-full h-1.5 bg-indigo-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 transition-all duration-300"
              style={{ width: `${Math.max(5, progressPct)}%` }}
            />
          </div>
          {livePreview && (
            <div className="pt-2 border-t border-indigo-200/70 flex flex-wrap gap-x-5 gap-y-1 text-xs text-indigo-800 tabular-nums">
              <span><strong>{livePreview.fileCount.toLocaleString()}</strong> source files found</span>
              <span><strong>{livePreview.languages.slice(0, 4).map((l) => `${l.name} (${l.percentage}%)`).join(', ') || 'Scanning'}</strong></span>
              <span><strong>{livePreview.detectedManifests.length}</strong> manifests</span>
              <span><strong>{livePreview.sqlAndSchemaSnippets.length}</strong> schema files</span>
              <span><strong>{livePreview.routeAndControllerSnippets.length}</strong> route files</span>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-slate-600">
        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
        <span>Fast local static extraction · Compact evidence upload · Zero code execution</span>
      </div>

      {!activeProfile ? (
        <EmptyState
          title="No System Knowledge Profile yet"
          description="Upload a ZIP archive of your thesis software project to extract verified modules, database tables, API endpoints, and feature evidence."
          action={
            <PrimaryButton onClick={() => inputRef.current?.click()} disabled={busy}>
              <Upload className="w-4 h-4" />
              Select .zip archive
            </PrimaryButton>
          }
        />
      ) : (
        <div className="space-y-6">
          {systemProfiles.length > 1 && (
            <div className="flex items-center gap-2 flex-wrap">
              {systemProfiles.map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => setSelectedId(sp.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                    sp.id === activeProfile.id
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {sp.archiveName} ({formatTimestamp(sp.createdAt)})
                </button>
              ))}
            </div>
          )}

          {/* Profile header summary */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{activeProfile.archiveName}</h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {activeProfile.fileCount.toLocaleString()} files inspected · {(activeProfile.totalSizeBytes / 1024).toFixed(1)} KB uncompressed · Analyzed {formatTimestamp(activeProfile.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await deleteSubDoc(project.id, 'systemProfiles', activeProfile.id);
                  await onRefresh();
                }}
                aria-label="Delete system profile"
                className="p-1.5 text-slate-400 hover:text-rose-700 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-5">
              <div>
                <div className="text-xs font-semibold text-slate-700 mb-2">Languages</div>
                <ul className="space-y-1 text-xs text-slate-600">
                  {(activeProfile.languages ?? []).map((l) => (
                    <li key={l.name} className="flex justify-between tabular-nums">
                      <span>{l.name}</span>
                      <span className="text-slate-500">{l.files} files ({l.percentage}%)</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-700 mb-2">Frameworks detected</div>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {(activeProfile.frameworks ?? []).join(' · ') || 'None explicitly detected'}
                </p>
                <div className="text-xs font-semibold text-slate-700 mt-4 mb-1">Key dependencies</div>
                <p className="text-xs text-slate-600 leading-relaxed font-mono">
                  {(activeProfile.dependencies ?? []).slice(0, 18).join(', ') || 'None listed'}
                </p>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1">Authentication</div>
                <p className="text-xs text-slate-600 leading-relaxed">{activeProfile.authSummary || 'Not detected'}</p>
                <div className="text-xs font-semibold text-slate-700 mt-3 mb-1">Roles & permissions</div>
                <p className="text-xs text-slate-600 leading-relaxed">{activeProfile.rolesSummary || 'Not detected'}</p>
              </div>
            </div>

            {activeProfile.architectureNotes && (
              <div className="mt-5 pt-4 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-700 mb-1">Architecture notes</div>
                <p className="text-sm text-slate-700 leading-relaxed">{activeProfile.architectureNotes}</p>
              </div>
            )}
          </div>

          {/* Detected Features with Status & Evidence */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Verified feature inventory ({(activeProfile.features ?? []).length})</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                    <th className="px-6 py-2.5">Feature</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Evidence</th>
                    <th className="px-6 py-2.5">File Path</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(activeProfile.features ?? []).map((f, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/60">
                      <td className="px-6 py-3 font-medium text-slate-900">{f.name}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusText label={f.status} tone={getSeverityTone(f.status)} />
                      </td>
                      <td className="px-4 py-3 text-slate-600 text-xs">{f.evidence}</td>
                      <td className="px-6 py-3 font-mono text-xs text-slate-600">{f.filePath}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Database Tables & API Endpoints */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Database tables & schemas ({(activeProfile.databaseTables ?? []).length})</h3>
              </div>
              {(activeProfile.databaseTables ?? []).length === 0 ? (
                <div className="p-6 text-sm text-slate-500">No SQL or ORM table definitions detected.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {(activeProfile.databaseTables ?? []).map((t, idx) => (
                    <div key={idx} className="px-6 py-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-semibold text-slate-900">{t.name}</span>
                        <span className="font-mono text-[11px] text-slate-500 truncate">{t.evidencePath}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">{t.columnsSummary}</p>
                      {t.relationships && <p className="text-xs text-indigo-700 mt-0.5">{t.relationships}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">API endpoints ({(activeProfile.apiEndpoints ?? []).length})</h3>
              </div>
              {(activeProfile.apiEndpoints ?? []).length === 0 ? (
                <div className="p-6 text-sm text-slate-500">No HTTP route definitions detected.</div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                  {(activeProfile.apiEndpoints ?? []).map((ep, idx) => (
                    <div key={idx} className="px-6 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          <span className="text-indigo-700 mr-2">{ep.method}</span>
                          {ep.path}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 truncate">{ep.evidencePath}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">{ep.purpose}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
