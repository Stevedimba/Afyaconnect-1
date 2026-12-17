import React, { useState } from 'react';
import {
  X,
  HelpCircle,
  CheckCircle2,
  ArrowRight,
  BookOpen,
  PhoneCall,
  ShieldCheck,
  UserPlus,
  Users,
  Pill,
  Send,
  Truck,
  HeartPulse,
  ExternalLink,
} from 'lucide-react';
import { Role } from '../../types';

interface HelpGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  role: Role;
  onNavigateTab?: (tab: string) => void;
}

export const HelpGuideModal: React.FC<HelpGuideModalProps> = ({
  isOpen,
  onClose,
  role,
  onNavigateTab,
}) => {
  const [activeHelpTab, setActiveHelpTab] = useState<'start_here' | 'common_tasks' | 'security_faq'>('start_here');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex justify-center animate-in fade-in duration-150 items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white w-full shadow-2xl border border-slate-200 flex flex-col rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <HelpCircle className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">AfyaCare Quick Guide &amp; Support</h2>
              <p className="text-xs text-slate-500">
                Simple first • Designed for busy pharmacy professionals
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="px-5 border-b border-slate-100 bg-slate-50/60 flex items-center gap-4 text-xs font-semibold">
          <button
            onClick={() => setActiveHelpTab('start_here')}
            className={`py-3 border-b-2 transition-colors cursor-pointer ${
              activeHelpTab === 'start_here'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            1. Start Here (New User Checklist)
          </button>
          <button
            onClick={() => setActiveHelpTab('common_tasks')}
            className={`py-3 border-b-2 transition-colors cursor-pointer ${
              activeHelpTab === 'common_tasks'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            2. Common Tasks Directory
          </button>
          <button
            onClick={() => setActiveHelpTab('security_faq')}
            className={`py-3 border-b-2 transition-colors cursor-pointer ${
              activeHelpTab === 'security_faq'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            3. Privacy &amp; Access Controls
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 overflow-y-auto flex-1 text-xs space-y-4">
          {activeHelpTab === 'start_here' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-emerald-50/80 rounded-xl border border-emerald-200">
                <h3 className="font-bold text-emerald-950 text-sm mb-1">
                  Welcome to AfyaCare!
                </h3>
                <p className="text-emerald-800 leading-relaxed text-xs">
                  Here is the simple 4-step path to get your pharmacy branch fully operational in minutes.
                </p>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    step: '1',
                    title: 'Add your pharmacy staff',
                    desc: 'Create accounts for your pharmacists, technicians, and delivery assistants.',
                    tab: 'staff',
                    icon: <Users className="w-4 h-4 text-slate-600" />,
                  },
                  {
                    step: '2',
                    title: 'Add your first patient',
                    desc: 'Register chronic disease patients, their contacts, and caregiver circle.',
                    tab: 'patients',
                    icon: <UserPlus className="w-4 h-4 text-slate-600" />,
                  },
                  {
                    step: '3',
                    title: 'Check communications gateway',
                    desc: 'Verify RP Digital connected status for SMS and automated refill calls.',
                    tab: 'communications',
                    icon: <PhoneCall className="w-4 h-4 text-slate-600" />,
                  },
                  {
                    step: '4',
                    title: 'Start managing patient care',
                    desc: 'Verify prescriptions, review scheduled refills, and record doorstep vitals.',
                    tab: 'dashboard',
                    icon: <HeartPulse className="w-4 h-4 text-slate-600" />,
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="p-3 bg-white rounded-xl border border-slate-200 hover:border-slate-300 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-800 font-bold flex items-center justify-center text-xs shrink-0 mt-0.5">
                        {item.step}
                      </div>
                      <div>
                        <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                          {item.icon}
                          <span>{item.title}</span>
                        </div>
                        <p className="text-slate-500 text-[11px] mt-0.5">{item.desc}</p>
                      </div>
                    </div>
                    {onNavigateTab && (
                      <button
                        onClick={() => {
                          onClose();
                          onNavigateTab(item.tab);
                        }}
                        className="px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors cursor-pointer shrink-0"
                      >
                        Go →
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeHelpTab === 'common_tasks' && (
            <div className="space-y-3">
              <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider font-mono">
                "Where do I go to..."
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  {
                    question: 'Dispense a medication?',
                    answer: 'Go to Pharmacy → Dispensing. Select batch via FEFO and confirm.',
                    tab: 'pharmacy:dispensing',
                  },
                  {
                    question: 'Process an upcoming refill?',
                    answer: 'Go to Patient Care → Refills. Approve packaging and schedule delivery.',
                    tab: 'care:refills',
                  },
                  {
                    question: 'Assign patient to a pharmacist?',
                    answer: 'Open Patient Directory → Click "Assign / Reassign" on any patient.',
                    tab: 'patients',
                  },
                  {
                    question: 'Schedule a doorstep delivery?',
                    answer: 'Go to Operations → Deliveries or create directly from patient profile.',
                    tab: 'delivery',
                  },
                  {
                    question: 'Send an SMS refill reminder?',
                    answer: 'Go to Communication → Messages. Select pre-approved template.',
                    tab: 'communications',
                  },
                  {
                    question: 'Update pharmacy logo or branding?',
                    answer: 'Go to Settings → Pharmacy Profile → Upload Logo & Brand Colors.',
                    tab: 'settings',
                  },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5 text-xs"
                  >
                    <div className="font-bold text-slate-900">{item.question}</div>
                    <p className="text-slate-600 text-[11px] leading-relaxed">{item.answer}</p>
                    {onNavigateTab && (
                      <button
                        onClick={() => {
                          onClose();
                          onNavigateTab(item.tab);
                        }}
                        className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 inline-flex items-center gap-1 cursor-pointer pt-0.5"
                      >
                        <span>Open module</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeHelpTab === 'security_faq' && (
            <div className="space-y-3">
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 text-xs">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Statutory Privacy &amp; Kenya DPA 2019 Compliance</span>
                </div>
                <p className="text-slate-600 text-[11px] leading-relaxed">
                  AfyaCare enforces strict privacy controls. Clinical diagnoses, physician notes, and
                  sensitive medical histories are strictly limited to licensed Pharmacists and Doctors.
                  Assistants and delivery riders only see contact details and delivery items under the
                  statutory Data Minimization rule.
                </p>
              </div>

              <div className="p-3 bg-white rounded-xl border border-slate-200 text-[11px] space-y-1 text-slate-600">
                <div className="font-bold text-slate-900 text-xs">Need Urgent Technical Support?</div>
                <div>Emergency Support Line: <strong>+254 20 790 0000</strong> (Toll Free)</div>
                <div>Operational Hours: 24/7 Monitored Gateway</div>
                <div>Email: <strong>support@afyacare.co.ke</strong></div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs">
          <span className="text-slate-500 font-mono text-[11px]">AfyaCare Platform v3.2</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors shadow-2xs"
          >
            Close Guide
          </button>
        </div>
      </div>
    </div>
  );
};
