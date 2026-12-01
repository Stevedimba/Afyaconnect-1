import React, { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, ExternalLink } from 'lucide-react';
import { api } from '../../services/api';

export type PrivacyTouchpointId =
  | 'first_booking'
  | 'first_consultation'
  | 'prescription_upload'
  | 'first_purchase'
  | 'first_counselling';

interface ContextualPrivacyNoticeCardProps {
  touchpoint: PrivacyTouchpointId;
  facilityId?: string;
  facilityName?: string;
  compact?: boolean;
}

export const ContextualPrivacyNoticeCard: React.FC<ContextualPrivacyNoticeCardProps> = ({
  touchpoint,
  facilityId,
  facilityName,
  compact = false,
}) => {
  const [loading, setLoading] = useState(true);
  const [acknowledged, setAcknowledged] = useState(false);
  const [saving, setSaving] = useState(false);
  const [meta, setMeta] = useState<{
    title: string;
    summary: string;
    controller_label: string;
    clinical_notice: boolean;
  } | null>(null);
  const [acknowledgedAt, setAcknowledgedAt] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getPatientTouchpointStatus()
      .then((res) => {
        if (!active) return;
        const m = res.metadata?.[touchpoint];
        if (m) setMeta(m);
        const existing = (res.acknowledged || []).find((a: any) => a.touchpoint === touchpoint);
        if (existing) {
          setAcknowledged(true);
          setAcknowledgedAt(existing.acknowledged_at || null);
        } else {
          setAcknowledged(false);
          setAcknowledgedAt(null);
        }
      })
      .catch(() => {
        // Fallback metadata if network call unavailable
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [touchpoint]);

  const handleAcknowledge = async () => {
    setSaving(true);
    try {
      const res = await api.acknowledgePatientTouchpoint({
        touchpoint,
        context_facility_id: facilityId,
        context_facility_name: facilityName,
      });
      setAcknowledged(true);
      setAcknowledgedAt(res.record?.acknowledged_at || new Date().toISOString());
    } catch {
      // Ignore silent errors; allow user to continue
    } finally {
      setSaving(false);
    }
  };

  if (loading) return null;

  if (acknowledged && compact) {
    return null;
  }

  const fallbackTitles: Record<PrivacyTouchpointId, string> = {
    first_booking: 'Data Protection Notice — Consultation Booking',
    first_consultation: 'Clinical & Telehealth Privacy Notice',
    prescription_upload: 'Prescription Data & Pharmacy Confidentiality Notice',
    first_purchase: 'Pharmacy Order & Delivery Privacy Minimisation Notice',
    first_counselling: 'Counselling & Mental Health Enhanced Confidentiality Notice',
  };

  const title = meta?.title || fallbackTitles[touchpoint];
  const controller =
    meta?.controller_label ||
    (facilityName
      ? `${facilityName} (Clinical Controller) · Klinik Telehealth Limited (Platform Processor)`
      : 'Selected Healthcare Provider (Clinical Controller) · Klinik Telehealth Limited (Platform Controller/Processor)');

  if (acknowledged) {
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span className="font-medium text-slate-800">{title}</span>
          {acknowledgedAt && (
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              · Acknowledged {new Date(acknowledgedAt).toLocaleDateString()}
            </span>
          )}
        </div>
        <a
          href="/patient-privacy-notice"
          onClick={(e) => {
            e.preventDefault();
            window.history.pushState({}, '', '/patient-privacy-notice');
            window.dispatchEvent(new PopStateEvent('popstate'));
          }}
          className="text-sky-700 hover:underline font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <span>Full Privacy Notice</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-slate-900">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{title}</span>
        </div>
        <span className="font-mono text-[11px] text-slate-500 uppercase tracking-wide">
          Kenya DPA 2019 · First-Time Notice
        </span>
      </div>

      <p className="text-slate-600 leading-relaxed">
        {meta?.summary ||
          'Your clinical and personal details are shared solely with your chosen licensed healthcare provider under strict access controls. Couriers only receive delivery logistics — never prescriptions, diagnoses, or clinical notes.'}
      </p>

      <div className="text-[11px] text-slate-500">
        <strong className="text-slate-700">Responsible Controller:</strong> {controller}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
        <div className="flex items-center gap-3">
          <a
            href="/patient-privacy-notice"
            onClick={(e) => {
              e.preventDefault();
              window.history.pushState({}, '', '/patient-privacy-notice');
              window.dispatchEvent(new PopStateEvent('popstate'));
            }}
            className="text-sky-700 hover:underline font-medium inline-flex items-center gap-1"
          >
            <span>Patient Privacy Notice</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href="/patient-consent-policy"
            onClick={(e) => {
              e.preventDefault();
              window.history.pushState({}, '', '/patient-consent-policy');
              window.dispatchEvent(new PopStateEvent('popstate'));
            }}
            className="text-sky-700 hover:underline font-medium inline-flex items-center gap-1"
          >
            <span>Consent Policy</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={handleAcknowledge}
          className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
        >
          {saving ? 'Recording...' : 'Acknowledge & Continue'}
        </button>
      </div>
    </div>
  );
};
