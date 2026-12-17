import React from 'react';
import { Clock, ShieldAlert, CheckCircle2, LogOut } from 'lucide-react';

interface InactivityWarningModalProps {
  isOpen: boolean;
  remainingSeconds: number;
  onStayLoggedIn: () => void;
  onLogout: () => void;
}

export const InactivityWarningModal: React.FC<InactivityWarningModalProps> = ({
  isOpen,
  remainingSeconds,
  onStayLoggedIn,
  onLogout,
}) => {
  if (!isOpen) return null;

  const progressPercent = Math.max(0, Math.min(100, (remainingSeconds / 15) * 100));

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex justify-center animate-in fade-in duration-200 items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white shadow-2xl border border-amber-200 w-full animate-in zoom-in-95 duration-150 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Top Accent Strip */}
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-rose-500 to-amber-500" />

        <div className="p-6 text-center space-y-4">
          {/* Animated Clock / Security Icon */}
          <div className="mx-auto w-16 h-16 rounded-2xl bg-amber-50 border-2 border-amber-300 flex items-center justify-center relative">
            <Clock className="w-8 h-8 text-amber-600 animate-pulse" />
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 border-2 border-white animate-ping" />
          </div>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wider">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Inactivity Security Alert</span>
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              Session Expiring in {remainingSeconds} Seconds
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
              No activity has been detected for 45 seconds. In compliance with Kenya ODPC and Pharmacy and Poisons Board (PPB) sensitive health data protection standards, your session will automatically log off at 1 minute of inactivity.
            </p>
          </div>

          {/* Countdown Progress Visual */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-slate-500">Auto-Logoff Countdown</span>
              <span className="font-bold text-rose-600 text-sm">
                00:{remainingSeconds.toString().padStart(2, '0')}
              </span>
            </div>
            <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-500 to-rose-600 transition-all duration-1000 ease-linear rounded-full"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="text-[10px] text-slate-400">
              Moving your mouse, tapping the screen, or pressing any key will immediately keep you signed in.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={onStayLoggedIn}
              className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-xs transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Stay Logged In</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-500" />
              <span>Log Out Now</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
