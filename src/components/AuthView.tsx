import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, BookOpenCheck, FileCheck2, FolderGit2, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { Banner } from './ui/Primitives';

export function AuthView() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSignIn(): Promise<void> {
    setError('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setError(
          `This domain (${host}) is not yet authorized for Firebase sign-in. Open Firebase Console > Authentication > Settings > Authorized domains and add "${host}".`,
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setError('Sign-in popup was closed before finishing. Please try again.');
      } else if (code === 'auth/popup-blocked') {
        setError('Your browser blocked the sign-in popup. Please allow popups for this site and try again.');
      } else {
        const msg = err instanceof Error ? err.message : 'Sign-in was canceled or failed.';
        setError(msg.replace('Firebase: ', ''));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-white flex flex-col lg:flex-row">
      {/* Left editorial anchor */}
      <div className="flex-1 bg-slate-50 border-b lg:border-b-0 lg:border-r border-slate-200 p-8 sm:p-12 lg:p-16 flex flex-col justify-between">
        <div>
          <span className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap">
            THESISMATE AI
          </span>
        </div>

        <div className="my-12 max-w-xl">
          <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-slate-900 leading-[1.12]">
            Write, verify, and defend your thesis with real system evidence.
          </h1>
          <p className="mt-5 text-base text-slate-600 leading-relaxed">
            An academic manuscript workspace that checks Chapters 1 through 5 against your actual software source code, database schema, and institutional PDF formatting guidelines.
          </p>

          <div className="mt-10 divide-y divide-slate-200 border-y border-slate-200">
            <div className="py-4 flex items-start gap-3.5">
              <FolderGit2 className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">ZIP Source-Code & Schema Verification</h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  Static, non-executing inspection maps modules, tables, routes, and feature statuses with file-path evidence.
                </p>
              </div>
            </div>
            <div className="py-4 flex items-start gap-3.5">
              <FileCheck2 className="w-5 h-5 text-violet-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">PDF Formatting Compliance & OCR</h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  Extracts verifiable margins, typography, citation rules, and preliminary page requirements from university guides.
                </p>
              </div>
            </div>
            <div className="py-4 flex items-start gap-3.5">
              <BookOpenCheck className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Writing Style Studio & Defense Simulator</h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  Switch across five academic writing styles with approval-gated edits and practice against six panelist roles.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0" />
          <span>Isolated per-user research projects · Server-side AI calls · Never executes uploaded code</span>
        </div>
      </div>

      {/* Right sign-in panel */}
      <div className="lg:w-[460px] shrink-0 flex items-center justify-center p-8 sm:p-12 bg-white">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Sign in to your workspace</h2>
          <p className="text-sm text-slate-600 mt-2 mb-6 leading-relaxed">
            Access your private research projects, manuscripts, system profiles, and defense preparation history.
          </p>

          {error && <Banner tone="error" message={error} onDismiss={() => setError('')} />}

          <button
            type="button"
            onClick={handleSignIn}
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {loading ? 'Connecting account...' : 'Continue with Google'}
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>

          <p className="text-xs text-slate-500 mt-6 leading-relaxed">
            Every project is strictly scoped to your verified account. Manuscript content is never overwritten without your explicit review and approval.
          </p>
        </div>
      </div>
    </div>
  );
}
