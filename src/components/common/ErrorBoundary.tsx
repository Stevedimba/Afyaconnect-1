import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertCircle, RotateCcw, LogOut, ShieldAlert } from 'lucide-react';
import { clearSession } from '../../services/api';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[AfyaConnect ErrorBoundary] Uncaught render error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (this.props.onReset) {
      this.props.onReset();
    } else {
      window.location.reload();
    }
  };

  private handleSignOut = () => {
    clearSession();
    window.location.href = '/';
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-lg w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/30">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white tracking-tight">
                  {this.props.fallbackTitle || 'Workspace Display Error'}
                </h1>
                <p className="text-xs text-slate-400">
                  AfyaConnect safely halted view rendering to protect patient records.
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-slate-950/80 rounded-xl border border-slate-800/80 text-xs text-slate-300 space-y-2">
              <div className="flex items-center gap-2 text-rose-400 font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Error Diagnostic</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed font-mono break-words">
                {this.state.error?.message || 'An unexpected rendering error occurred during dashboard initialisation.'}
              </p>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Your patient records and database transactions are intact. You can retry loading the workspace, or sign out and sign back in to re-synchronize your credentials.
            </p>

            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={this.handleReset}
                className="w-full sm:flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-lg text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry Loading Workspace</span>
              </button>
              <button
                type="button"
                onClick={this.handleSignOut}
                className="w-full sm:flex-1 py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium rounded-lg text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer border border-slate-700"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out to Login</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
