import { useState } from 'react';
import { MessageSquareQuote, Send, Trash2 } from 'lucide-react';
import { apiPostJson } from '../lib/api';
import { createSubDoc, deleteSubDoc, formatTimestamp, updateSubDoc } from '../lib/firestoreService';
import {
  PANELIST_ROLES,
  type Chapter,
  type DefenseMessage,
  type DefenseSession,
  type PanelistRole,
  type ResearchProject,
  type SystemProfile,
} from '../types';
import { Banner, EmptyState, PrimaryButton, SectionHeader, StatusText } from './ui/Primitives';

export function DefenseSimulatorModule({
  project,
  chapters,
  systemProfiles,
  sessions,
  onRefresh,
}: {
  project: ResearchProject | null;
  chapters: Chapter[];
  systemProfiles: SystemProfile[];
  sessions: DefenseSession[];
  onRefresh: () => Promise<void>;
}) {
  const [role, setRole] = useState<PanelistRole>('Technical Panelist');
  const [focusTopic, setFocusTopic] = useState('System architecture and database integrity');
  const [activeId, setActiveId] = useState<string>(sessions[0]?.id ?? '');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!project) {
    return (
      <EmptyState
        title="Select a project to practice defense"
        description="Simulate realistic thesis defense Q&A with six specialized panelist roles grounded in your actual manuscript and system evidence."
      />
    );
  }

  const activeSession = sessions.find((s) => s.id === activeId) ?? sessions[0] ?? null;

  const manuscriptContext = chapters
    .slice(0, 5)
    .map((c) => `${c.code}: ${c.title}\n${(c.plainText || '').slice(0, 2200)}`)
    .join('\n\n');

  const systemContext = systemProfiles[0]
    ? JSON.stringify({
        frameworks: systemProfiles[0].frameworks,
        tables: (systemProfiles[0].databaseTables ?? []).slice(0, 18),
        features: (systemProfiles[0].features ?? []).slice(0, 25),
        auth: systemProfiles[0].authSummary,
      })
    : undefined;

  async function startSession(): Promise<void> {
    if (!project) return;
    setBusy(true);
    setError('');
    try {
      const qRes = await apiPostJson<{ question: string; intent: string; evidenceReferenced: string }>('/api/ai/defense', {
        mode: 'question',
        panelistRole: role,
        focusTopic: focusTopic.trim() || 'Overall research defense',
        projectTitle: project.title,
        manuscriptContext,
        systemContext,
        previousQuestions: [],
      });

      const firstMsg: DefenseMessage = {
        role: 'panelist',
        text: qRes.question,
        intent: qRes.intent,
        evidenceReferenced: qRes.evidenceReferenced,
        timestamp: new Date().toISOString(),
      };

      const saved = await createSubDoc<DefenseSession>(project.id, 'defenseSessions', 'def', {
        panelistRole: role,
        focusTopic: focusTopic.trim() || 'Overall research defense',
        messages: [firstMsg],
        averageScore: 0,
        status: 'Active',
      });
      setActiveId(saved.id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start defense session.');
    } finally {
      setBusy(false);
    }
  }

  async function submitAnswer(): Promise<void> {
    if (!project || !activeSession || answer.trim().length < 8) return;
    const lastQuestion = [...activeSession.messages].reverse().find((m) => m.role === 'panelist')?.text ?? '';
    if (!lastQuestion) return;

    setBusy(true);
    setError('');
    const candidateMsg: DefenseMessage = {
      role: 'candidate',
      text: answer.trim(),
      timestamp: new Date().toISOString(),
    };

    try {
      const evalRes = await apiPostJson<{
        score: number;
        criteria: { accuracy: number; completeness: number; technicalUnderstanding: number; clarity: number; relevance: number };
        feedback: string;
        missingPoints: string[];
        suggestedImprovements: string[];
        supportingEvidence: string;
      }>('/api/ai/defense', {
        mode: 'evaluate',
        panelistRole: activeSession.panelistRole,
        focusTopic: activeSession.focusTopic,
        projectTitle: project.title,
        manuscriptContext,
        systemContext,
        question: lastQuestion,
        userAnswer: candidateMsg.text,
      });

      const evalMsg: DefenseMessage = {
        role: 'evaluation',
        text: evalRes.feedback,
        score: evalRes.score,
        criteria: evalRes.criteria,
        missingPoints: evalRes.missingPoints,
        suggestedImprovements: evalRes.suggestedImprovements,
        evidenceReferenced: evalRes.supportingEvidence,
        timestamp: new Date().toISOString(),
      };

      const nextMessages = [...activeSession.messages, candidateMsg, evalMsg];
      const evalScores = nextMessages.filter((m) => m.role === 'evaluation' && typeof m.score === 'number').map((m) => m.score as number);
      const avg = evalScores.length ? Math.round(evalScores.reduce((a, b) => a + b, 0) / evalScores.length) : 0;

      await updateSubDoc(project.id, 'defenseSessions', activeSession.id, {
        messages: nextMessages,
        averageScore: avg,
      });
      setAnswer('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to evaluate answer.');
    } finally {
      setBusy(false);
    }
  }

  async function askFollowUp(): Promise<void> {
    if (!project || !activeSession) return;
    setBusy(true);
    setError('');
    try {
      const prevQuestions = activeSession.messages.filter((m) => m.role === 'panelist').map((m) => m.text);
      const qRes = await apiPostJson<{ question: string; intent: string; evidenceReferenced: string }>('/api/ai/defense', {
        mode: 'question',
        panelistRole: activeSession.panelistRole,
        focusTopic: activeSession.focusTopic,
        projectTitle: project.title,
        manuscriptContext,
        systemContext,
        previousQuestions: prevQuestions,
      });

      const nextMessages: DefenseMessage[] = [
        ...activeSession.messages,
        {
          role: 'panelist',
          text: qRes.question,
          intent: qRes.intent,
          evidenceReferenced: qRes.evidenceReferenced,
          timestamp: new Date().toISOString(),
        },
      ];

      await updateSubDoc(project.id, 'defenseSessions', activeSession.id, { messages: nextMessages });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate next question.');
    } finally {
      setBusy(false);
    }
  }

  const lastRole = activeSession?.messages[activeSession.messages.length - 1]?.role;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="AI Defense Simulator"
        description="Practice answering evidence-based panel questions across six specialized examiner roles with rubric scoring and missing-point coaching."
      />

      {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Session starter + history */}
        <div className="xl:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <h2 className="text-sm font-semibold text-slate-900">Start new defense session</h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Panelist role</label>
              <select value={role} onChange={(e) => setRole(e.target.value as PanelistRole)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {PANELIST_ROLES.map((p) => (
                  <option key={p.role} value={p.role}>{p.role}</option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                {PANELIST_ROLES.find((p) => p.role === role)?.focus}
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Focus topic</label>
              <input
                type="text"
                value={focusTopic}
                onChange={(e) => setFocusTopic(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <PrimaryButton onClick={startSession} disabled={busy} className="w-full">
              <MessageSquareQuote className="w-4 h-4" />
              {busy ? 'Preparing question...' : 'Start simulation'}
            </PrimaryButton>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-700">
              Recorded sessions ({sessions.length})
            </div>
            {sessions.length === 0 ? (
              <div className="p-4 text-xs text-slate-500">No defense sessions yet.</div>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {sessions.map((s) => (
                  <li key={s.id} className={`px-4 py-3 flex items-start justify-between gap-2 ${s.id === activeSession?.id ? 'bg-indigo-50/60' : 'hover:bg-slate-50'}`}>
                    <button type="button" onClick={() => setActiveId(s.id)} className="text-left flex-1 min-w-0 cursor-pointer">
                      <div className="text-xs font-semibold text-slate-900 truncate">{s.panelistRole}</div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">{s.focusTopic}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        Avg {s.averageScore || '—'}/100 · {formatTimestamp(s.updatedAt)}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteSubDoc(project.id, 'defenseSessions', s.id);
                        await onRefresh();
                      }}
                      className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                      aria-label="Delete session"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Interactive transcript */}
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[540px]">
          {!activeSession ? (
            <div className="flex-1 flex items-center justify-center p-10 text-center">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Ready when you are</h3>
                <p className="text-sm text-slate-600 mt-1 max-w-md">
                  Select a panelist role and focus topic on the left to generate your first thesis defense question.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">{activeSession.panelistRole}</h2>
                  <p className="text-xs text-slate-500">{activeSession.focusTopic}</p>
                </div>
                <StatusText
                  label={activeSession.averageScore > 0 ? `Practice average: ${activeSession.averageScore}/100` : 'Session active'}
                  tone="accent"
                />
              </div>

              <div className="flex-1 p-6 space-y-4 overflow-y-auto">
                {activeSession.messages.map((m, idx) => {
                  if (m.role === 'panelist') {
                    return (
                      <div key={idx} className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                        <div className="text-xs font-semibold text-slate-700 mb-1">Panelist question</div>
                        <p className="text-sm text-slate-900 leading-relaxed">{m.text}</p>
                        {(m.intent || m.evidenceReferenced) && (
                          <div className="text-[11px] text-slate-500 mt-2 pt-2 border-t border-slate-200/70">
                            {m.intent && <span>Focus: {m.intent}</span>}
                            {m.evidenceReferenced && <span> · Evidence: {m.evidenceReferenced}</span>}
                          </div>
                        )}
                      </div>
                    );
                  }
                  if (m.role === 'candidate') {
                    return (
                      <div key={idx} className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-4 ml-6">
                        <div className="text-xs font-semibold text-indigo-700 mb-1">Your response</div>
                        <p className="text-sm text-slate-900 leading-relaxed whitespace-pre-wrap">{m.text}</p>
                      </div>
                    );
                  }
                  return (
                    <div key={idx} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-900">Evaluation feedback</span>
                        <span className="text-sm font-semibold text-indigo-700 tabular-nums">{m.score}/100</span>
                      </div>
                      {m.criteria && (
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs text-slate-600 tabular-nums pb-2 border-b border-slate-100">
                          <div>Accuracy: <strong className="text-slate-900">{m.criteria.accuracy}</strong></div>
                          <div>Complete: <strong className="text-slate-900">{m.criteria.completeness}</strong></div>
                          <div>Technical: <strong className="text-slate-900">{m.criteria.technicalUnderstanding}</strong></div>
                          <div>Clarity: <strong className="text-slate-900">{m.criteria.clarity}</strong></div>
                          <div>Relevance: <strong className="text-slate-900">{m.criteria.relevance}</strong></div>
                        </div>
                      )}
                      <p className="text-sm text-slate-700 leading-relaxed">{m.text}</p>
                      {(m.missingPoints ?? []).length > 0 && (
                        <div className="text-xs text-amber-800">
                          <strong>Missing points:</strong> {(m.missingPoints ?? []).join(' · ')}
                        </div>
                      )}
                      {(m.suggestedImprovements ?? []).length > 0 && (
                        <div className="text-xs text-indigo-700">
                          <strong>How to strengthen:</strong> {(m.suggestedImprovements ?? []).join(' · ')}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="p-4 border-t border-slate-200 bg-slate-50/60">
                {lastRole === 'evaluation' ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-600">Review the feedback above, then continue with a follow-up question.</span>
                    <PrimaryButton onClick={askFollowUp} disabled={busy}>
                      {busy ? 'Generating...' : 'Next panelist question'}
                    </PrimaryButton>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <textarea
                      rows={3}
                      value={answer}
                      onChange={(e) => setAnswer(e.target.value)}
                      placeholder="Type your defense response as clearly and specifically as you would speak to the panel..."
                      className="flex-1 p-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                    />
                    <PrimaryButton onClick={submitAnswer} disabled={busy || answer.trim().length < 8} className="self-end">
                      <Send className="w-4 h-4" />
                      {busy ? 'Evaluating...' : 'Submit answer'}
                    </PrimaryButton>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
