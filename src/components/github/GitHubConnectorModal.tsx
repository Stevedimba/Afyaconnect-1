import React, { useState, useEffect } from 'react';
import {
  Github,
  GitBranch,
  GitCommit,
  CheckCircle2,
  ExternalLink,
  UploadCloud,
  Key,
  Copy,
  Check,
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  useCreateForm,
  emitAppToast,
  sanitizeFriendlyErrorMessage,
} from '../../hooks/useCreateForm';
import {
  getInputErrorClass,
  FormFieldError,
  FormBannerError,
  FormSubmitButton,
} from '../common/FormError';

interface GitStatus {
  connected: boolean;
  github_user: string;
  github_name: string;
  email: string;
  repo_url: string;
  clone_url: string;
  branch: string;
  author: string;
  last_commit: string;
  uncommitted_changes: number;
  clean: boolean;
}

export const GitHubConnectorModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
}> = ({ isOpen, onClose }) => {
  const [status, setStatus] = useState<GitStatus | null>(null);
  const [token, setToken] = useState<string>('');
  const [pushResult, setPushResult] = useState<{ success: boolean; message: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [oauthConnecting, setOauthConnecting] = useState<boolean>(false);
  const [oauthError, setOauthError] = useState<string | null>(null);
  const pushFormHook = useCreateForm<'token'>();

  const fetchStatus = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/git/status');
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
      }
    } catch (e) {
      console.error('Failed to load git status:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchStatus();
      setPushResult(null);
      setOauthError(null);
      pushFormHook.resetFormState();
    }
  }, [isOpen]);

  // Listen for OAuth postMessage callback
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'GITHUB_AUTH_SUCCESS') {
        setOauthConnecting(false);
        if (event.data.error) {
          setOauthError(event.data.error);
        } else {
          fetchStatus();
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleOAuthConnect = async () => {
    try {
      setOauthConnecting(true);
      setOauthError(null);
      const res = await fetch('/api/auth/github/url');
      const data = await res.json();

      if (!data.configured) {
        setOauthConnecting(false);
        setOauthError(sanitizeFriendlyErrorMessage(data.message) || 'GitHub OAuth is not configured on this server.');
        return;
      }

      // Open OAuth provider URL directly in popup
      const authWindow = window.open(
        data.url,
        'github_oauth_popup',
        'width=600,height=750,menubar=no,toolbar=no'
      );

      if (!authWindow) {
        setOauthConnecting(false);
        const msg = 'Please allow popups to connect with GitHub.';
        setOauthError(msg);
        emitAppToast(msg, 'error');
      }
    } catch (err: any) {
      setOauthConnecting(false);
      setOauthError(sanitizeFriendlyErrorMessage(err?.message) || 'Could not initiate GitHub OAuth.');
    }
  };

  const handlePush = async (e: React.FormEvent) => {
    e.preventDefault();
    setPushResult(null);

    if (!pushFormHook.validateFields([{ field: 'token', value: token, required: true }])) return;

    await pushFormHook.runSubmit(
      async () => {
        const res = await fetch('/api/git/push', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: token.trim() }),
        });
        const contentType = res.headers.get('content-type') || '';
        const data = contentType.includes('application/json') ? await res.json() : null;
        if (res.ok && data?.success) {
          setPushResult({ success: true, message: data.message || 'Codebase pushed successfully.' });
          emitAppToast('Codebase pushed to GitHub successfully', 'success');
          fetchStatus();
          setToken('');
          pushFormHook.resetFormState();
        } else {
          throw new Error(sanitizeFriendlyErrorMessage(data?.error || data?.message, res.status) || 'Push failed. Please check your token.');
        }
      },
      {
        fallbackMessage: 'Could not push to GitHub. Please check your token and try again.',
      }
    );
  };

  const copyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 bg-slate-50/50">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 bg-slate-900 text-white rounded-lg shrink-0">
              <Github className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h2 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                  GitHub Repository Connection
                </h2>
                <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 whitespace-nowrap">
                  <CheckCircle2 className="w-3 h-3" />
                  Stevedimba
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                Synchronize AfyaCare codebase with GitHub repository
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-md transition-colors hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-slate-400 text-xs gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
              Reading Git repository state...
            </div>
          ) : (
            <>
              {/* Connected GitHub Profile Card */}
              <div className="p-4 rounded-xl border border-slate-200 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex items-center justify-between">
                <div className="flex items-center gap-3.5">
                  <img
                    src="https://avatars.githubusercontent.com/u/74706412?v=4"
                    alt="Steve Dimba"
                    loading="lazy"
                    decoding="async"
                    className="w-12 h-12 rounded-full border-2 border-emerald-400 object-cover shadow"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-white">Steve Dimba</span>
                      <span className="text-xs text-emerald-400 font-mono">@Stevedimba</span>
                    </div>
                    <div className="text-xs text-slate-300 mt-0.5">stevedimba@gmail.com</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-1">
                      <GitBranch className="w-3 h-3 text-emerald-400" />
                      Repository:{' '}
                      <span className="font-mono text-slate-200 font-semibold">
                        Stevedimba/klinik-afyacare-kenya
                      </span>
                    </div>
                  </div>
                </div>
                <a
                  href="https://github.com/Stevedimba/klinik-afyacare-kenya"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors border border-white/15 shrink-0"
                >
                  <span>View on GitHub</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              {/* Git Repository Diagnostics */}
              <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                    <GitCommit className="w-3.5 h-3.5 text-slate-600" />
                    Local Git Repository State
                  </div>
                  <button
                    onClick={fetchStatus}
                    className="text-[11px] text-slate-500 hover:text-slate-800 flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" /> Refresh
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="bg-white p-2.5 rounded-md border border-slate-200">
                    <span className="text-[11px] text-slate-400 block">Branch</span>
                    <span className="font-mono font-medium text-slate-800 flex items-center gap-1 mt-0.5">
                      <GitBranch className="w-3 h-3 text-emerald-600" />
                      {status?.branch || 'main'}
                    </span>
                  </div>
                  <div className="bg-white p-2.5 rounded-md border border-slate-200">
                    <span className="text-[11px] text-slate-400 block">Remote Origin</span>
                    <span className="font-mono text-[11px] text-slate-800 truncate block mt-0.5">
                      https://github.com/Stevedimba/klinik-afyacare-kenya.git
                    </span>
                  </div>
                  <div className="bg-white p-2.5 rounded-md border border-slate-200 sm:col-span-2">
                    <span className="text-[11px] text-slate-400 block">Head Commit</span>
                    <span className="font-mono text-xs text-slate-700 block mt-0.5 truncate">
                      {status?.last_commit || 'feat: AfyaCare Multi-Tenancy Platform with IDOR & Security Suite'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Push to GitHub via Personal Access Token */}
              <div className="p-4 rounded-lg border border-emerald-200 bg-emerald-50/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <UploadCloud className="w-4 h-4 text-emerald-600" />
                    Push Codebase to Stevedimba/klinik-afyacare-kenya
                  </div>
                  <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-medium">
                    Direct Sync
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  Enter your GitHub Personal Access Token (classic token with <code className="font-mono bg-emerald-100/70 px-1 py-0.2 rounded text-[11px]">repo</code> scope or fine-grained token with Contents write access) to push your commits directly to GitHub:
                </p>

                <FormBannerError message={pushFormHook.fieldErrors.form} />

                <form ref={pushFormHook.formRef} noValidate onSubmit={handlePush} className="space-y-1.5">
                  <div className="flex gap-2 items-start">
                    <div className="relative flex-1">
                      <Key className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="password"
                        name="token"
                        placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                        value={token}
                        onChange={(e) => {
                          setToken(e.target.value);
                          pushFormHook.clearFieldError('token');
                        }}
                        className={getInputErrorClass(
                          !!pushFormHook.fieldErrors.token,
                          'w-full pl-9 pr-3 py-1.5 text-xs font-mono border rounded-lg focus:outline-none bg-white',
                          'border-slate-300 focus:ring-1 focus:ring-slate-900'
                        )}
                      />
                    </div>
                    <FormSubmitButton
                      type="submit"
                      isSubmitting={pushFormHook.isSubmitting}
                      isSlow={pushFormHook.isSlow}
                      label="Push to GitHub"
                      loadingLabel="Pushing..."
                      icon={<UploadCloud className="w-3.5 h-3.5" />}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
                    />
                  </div>
                  <FormFieldError message={pushFormHook.fieldErrors.token} />
                </form>

                {pushResult && (
                  <div
                    className={`p-3 rounded-lg text-xs flex items-start gap-2 ${
                      pushResult.success
                        ? 'bg-emerald-100/70 text-emerald-900 border border-emerald-200'
                        : 'bg-rose-100/70 text-rose-900 border border-rose-200'
                    }`}
                  >
                    {pushResult.success ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <span className="font-mono text-[11px] leading-relaxed break-all">
                      {pushResult.message}
                    </span>
                  </div>
                )}
              </div>

              {/* Terminal CLI Push Instructions */}
              <div className="p-4 rounded-lg border border-slate-200 bg-slate-900 text-slate-100 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-semibold text-slate-200">Terminal CLI Commands</span>
                  <button
                    onClick={() =>
                      copyText(
                        'git remote add origin https://github.com/Stevedimba/klinik-afyacare-kenya.git\ngit branch -M main\ngit push -u origin main',
                        'cli'
                      )
                    }
                    className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"
                  >
                    {copied === 'cli' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copied === 'cli' ? 'Copied' : 'Copy Commands'}</span>
                  </button>
                </div>
                <pre className="text-[11px] font-mono text-emerald-300 leading-relaxed overflow-x-auto bg-black/40 p-2.5 rounded">
                  git remote add origin https://github.com/Stevedimba/klinik-afyacare-kenya.git{'\n'}
                  git branch -M main{'\n'}
                  git push -u origin main
                </pre>
              </div>

              {/* GitHub OAuth Flow Button (Optional SSO) */}
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <Github className="w-4 h-4 text-slate-700" />
                  <span>GitHub OAuth Single Sign-On</span>
                </div>
                <button
                  onClick={handleOAuthConnect}
                  disabled={oauthConnecting}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  {oauthConnecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ExternalLink className="w-3.5 h-3.5" />}
                  <span>Authorize via GitHub</span>
                </button>
              </div>

              {oauthError && (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>{oauthError}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 bg-slate-50">
          <div className="text-xs text-slate-500">
            Target Repo: <code className="font-mono text-slate-700">Stevedimba/klinik-afyacare-kenya</code>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
