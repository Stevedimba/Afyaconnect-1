import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import { api } from '../../services/api';

interface ConsentAuditItem {
  id: string;
  consent_type: string;
  channel: string;
  previous_value: boolean;
  new_value: boolean;
  source: string;
  created_at: string;
}

export const CommunicationPreferencesPanel: React.FC<{
  onSaved?: () => void;
}> = ({ onSaved }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [marketingEmail, setMarketingEmail] = useState(false);
  const [marketingSms, setMarketingSms] = useState(false);
  const [marketingWhatsapp, setMarketingWhatsapp] = useState(false);
  const [researchConsent, setResearchConsent] = useState(false);
  const [consentLogs, setConsentLogs] = useState<ConsentAuditItem[]>([]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getMyCommunicationPreferences();
      const prefs = res.preferences || {};
      setMarketingEmail(prefs.marketing_email === true);
      setMarketingSms(prefs.marketing_sms === true);
      setMarketingWhatsapp(prefs.marketing_whatsapp === true);
      setResearchConsent(prefs.research_consent === true);
      setConsentLogs(res.consent_logs || []);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Unable to load communication preferences.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.updateMyCommunicationPreferences({
        marketing_email: marketingEmail,
        marketing_sms: marketingSms,
        marketing_whatsapp: marketingWhatsapp,
        research_consent: researchConsent,
      });
      setConsentLogs(res.consent_logs || []);
      setFeedback({
        type: 'success',
        text: 'Your communication & research preferences have been saved and logged.',
      });
      onSaved?.();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Failed to update preferences.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-4 border border-slate-200 rounded-xl text-xs text-slate-500 flex items-center gap-2">
        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
        <span>Loading communication preferences...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-xs">
      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
        <div className="font-bold text-slate-900 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-slate-600" />
          <span>Essential Security &amp; Transactional Messages (Always Active)</span>
        </div>
        <p className="text-[11px] text-slate-600 leading-relaxed">
          Account verification links, password resets, security OTPs, prescription approvals, and delivery updates remain active to protect your account and service continuity.
        </p>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white">
        <label className="flex items-center justify-between p-3.5 cursor-pointer hover:bg-slate-50">
          <div className="pr-4">
            <div className="font-semibold text-slate-900">Optional Marketing Emails</div>
            <div className="text-[11px] text-slate-500">
              Health wellness tips, new AfyaConnect features, and optional partner updates via email. Default: off.
            </div>
          </div>
          <input
            type="checkbox"
            checked={marketingEmail}
            onChange={(e) => setMarketingEmail(e.target.checked)}
            className="w-4 h-4 rounded text-slate-900 shrink-0"
          />
        </label>

        <label className="flex items-center justify-between p-3.5 cursor-pointer hover:bg-slate-50">
          <div className="pr-4">
            <div className="font-semibold text-slate-900">Optional Marketing SMS</div>
            <div className="text-[11px] text-slate-500">
              Promotional announcements and optional health campaign notices via MobileSasa SMS. Default: off.
            </div>
          </div>
          <input
            type="checkbox"
            checked={marketingSms}
            onChange={(e) => setMarketingSms(e.target.checked)}
            className="w-4 h-4 rounded text-slate-900 shrink-0"
          />
        </label>

        <label className="flex items-center justify-between p-3.5 cursor-pointer hover:bg-slate-50">
          <div className="pr-4">
            <div className="font-semibold text-slate-900">Optional Marketing WhatsApp</div>
            <div className="text-[11px] text-slate-500">
              Promotional broadcasts and non-essential programme messages via WhatsApp. Default: off.
            </div>
          </div>
          <input
            type="checkbox"
            checked={marketingWhatsapp}
            onChange={(e) => setMarketingWhatsapp(e.target.checked)}
            className="w-4 h-4 rounded text-slate-900 shrink-0"
          />
        </label>

        <label className="flex items-center justify-between p-3.5 cursor-pointer hover:bg-slate-50">
          <div className="pr-4">
            <div className="font-semibold text-slate-900">
              Independent Clinical Research Participation Consent
            </div>
            <div className="text-[11px] text-slate-500">
              Separate opt-in for anonymized/approved healthcare research invitations. Independent of marketing opt-ins. Default: off.
            </div>
          </div>
          <input
            type="checkbox"
            checked={researchConsent}
            onChange={(e) => setResearchConsent(e.target.checked)}
            className="w-4 h-4 rounded text-slate-900 shrink-0"
          />
        </label>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl disabled:opacity-50 cursor-pointer"
        >
          {saving ? 'Saving Preferences...' : 'Save Consent Preferences'}
        </button>
      </div>

      {consentLogs.length > 0 && (
        <div className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-2">
          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Recorded Consent History</span>
          </div>
          <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 text-[11px]">
            {consentLogs.slice(0, 12).map((log) => (
              <div key={log.id} className="py-1.5 flex items-center justify-between gap-2">
                <span className="text-slate-700 font-mono">
                  {log.consent_type}: {String(log.previous_value)} → {String(log.new_value)} ({log.source})
                </span>
                <span className="text-slate-500 font-mono tabular-nums shrink-0">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
