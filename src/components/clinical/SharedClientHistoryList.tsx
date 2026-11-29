import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, FileAudio, Lock, Stethoscope, HeartHandshake } from 'lucide-react';

export interface SharedConsultationHistoryItem {
  id: string;
  source?: string;
  consultation_type: 'medical' | 'counselling';
  facility_id?: string;
  facility_name?: string;
  author_name: string;
  author_discipline?: string;
  author_reg_number?: string;
  subject_or_theme: string;
  chief_complaint?: string;
  diagnosis_summary?: string;
  treatment_plan?: string;
  summary_notes: string;
  patient_friendly_summary?: string;
  recommendations?: string[];
  risk_assessment_level?: string;
  follow_up_date?: string;
  audio_transcript?: string;
  consultant_reviewed?: boolean;
  consultant_reviewed_at?: string;
  consultant_edited?: boolean;
  restricted_to_mental_health?: boolean;
  created_at: string;
}

interface SharedClientHistoryListProps {
  records: SharedConsultationHistoryItem[];
  emptyMessage?: string;
}

export const SharedClientHistoryList: React.FC<SharedClientHistoryListProps> = ({
  records,
  emptyMessage = 'No shared consultation notes recorded for this client yet.',
}) => {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleTranscript = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (!records || records.length === 0) {
    return (
      <div className="p-4 border border-dashed border-slate-200 rounded-lg text-center text-slate-500 text-xs">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {records.map((item) => {
        const isCounselling = item.consultation_type === 'counselling';
        const showTranscript = Boolean(expandedIds[item.id]);

        return (
          <div
            key={item.id}
            className="border border-slate-200 rounded-xl bg-white p-3.5 space-y-2 text-xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold text-[10px] uppercase ${
                      isCounselling
                        ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                        : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    }`}
                  >
                    {isCounselling ? (
                      <HeartHandshake className="w-3 h-3" />
                    ) : (
                      <Stethoscope className="w-3 h-3" />
                    )}
                    <span>{isCounselling ? 'Counselling' : 'Medical / Clinical'}</span>
                  </span>
                  <span className="font-bold text-slate-900 text-xs">{item.subject_or_theme}</span>
                  {item.consultant_reviewed && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>
                        Consultant Reviewed{item.consultant_edited ? ' & Edited' : ''}
                      </span>
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  By <strong className="text-slate-700">{item.author_name}</strong>
                  {item.author_discipline ? ` (${item.author_discipline})` : ''}
                  {item.author_reg_number ? ` · Reg ${item.author_reg_number}` : ''}
                  {item.facility_name ? ` · ${item.facility_name}` : ''}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {item.created_at ? item.created_at.slice(0, 16).replace('T', ' ') : ''}
                </p>
                {item.risk_assessment_level && (
                  <span
                    className={`text-[10px] font-bold uppercase ${
                      item.risk_assessment_level === 'high'
                        ? 'text-rose-700'
                        : item.risk_assessment_level === 'moderate'
                          ? 'text-amber-700'
                          : 'text-slate-500'
                    }`}
                  >
                    Risk: {item.risk_assessment_level}
                  </span>
                )}
              </div>
            </div>

            {item.restricted_to_mental_health ? (
              <div className="flex items-center gap-1.5 text-slate-500 italic text-[11px]">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>{item.summary_notes}</span>
              </div>
            ) : (
              <div className="space-y-1.5">
                {item.chief_complaint && (
                  <p className="text-slate-700">
                    <strong className="text-slate-900">Presenting Concern:</strong> {item.chief_complaint}
                  </p>
                )}
                {item.diagnosis_summary && (
                  <p className="text-slate-700">
                    <strong className="text-slate-900">
                      {isCounselling ? 'Formulation:' : 'Assessment / Diagnosis:'}
                    </strong>{' '}
                    {item.diagnosis_summary}
                  </p>
                )}
                <p className="text-slate-800 whitespace-pre-line leading-relaxed">{item.summary_notes}</p>
                {item.treatment_plan && (
                  <p className="text-slate-700">
                    <strong className="text-slate-900">Plan / Follow-Up:</strong> {item.treatment_plan}
                  </p>
                )}
                {item.recommendations && item.recommendations.length > 0 && (
                  <p className="text-slate-600 text-[11px]">
                    <strong>Recommendations:</strong> {item.recommendations.join(' · ')}
                  </p>
                )}
                {item.audio_transcript && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => toggleTranscript(item.id)}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
                    >
                      <FileAudio className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{showTranscript ? 'Hide Consultation Transcript' : 'View Consultation Audio Transcript'}</span>
                      {showTranscript ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    {showTranscript && (
                      <div className="mt-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-700 whitespace-pre-line leading-relaxed">
                        {item.audio_transcript}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
