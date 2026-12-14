import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  CheckCircle2,
  Clock,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {
  FacilityNotificationSettings,
  NotificationEscalationLog,
  NotificationEscalationRule,
  NotificationModuleCategory,
} from '../../types';
import { api } from '../../services/api';

interface FacilityNotificationSettingsViewProps {
  facilityId: string;
  facilityName?: string;
  onBack?: () => void;
}

const MODULE_CATEGORIES: NotificationModuleCategory[] = [
  'Consultations',
  'Pharmacy',
  'Therapy',
  'Payments',
  'System Alerts',
];

function normalizePhoneInput(raw: string): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('254') && digits.length >= 12) return digits.slice(0, 12);
  if (digits.startsWith('0') && digits.length === 10) return `254${digits.slice(1)}`;
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) return `254${digits}`;
  return digits;
}

export const FacilityNotificationSettingsView: React.FC<FacilityNotificationSettingsViewProps> = ({
  facilityId,
  facilityName,
  onBack,
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [settings, setSettings] = useState<FacilityNotificationSettings | null>(null);
  const [staff, setStaff] = useState<
    Array<{ id: string; name: string; role: string; phone: string; email: string }>
  >([]);
  const [professionals, setProfessionals] = useState<
    Array<{ id: string; name: string; specialty: string; phone: string }>
  >([]);
  const [globalRules, setGlobalRules] = useState<NotificationEscalationRule[]>([]);
  const [escalationLogs, setEscalationLogs] = useState<NotificationEscalationLog[]>([]);

  const [newPhoneInput, setNewPhoneInput] = useState('');
  const [testPhoneInput, setTestPhoneInput] = useState('');
  const [testSafeSimulation, setTestSafeSimulation] = useState(true);
  const [sendingTest, setSendingTest] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    if (!facilityId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.getFacilityNotificationSettings(facilityId);
      setSettings(res.settings);
      setStaff(res.staff || []);
      setProfessionals(res.professionals || []);
      setGlobalRules(res.escalation_rules || []);
      setEscalationLogs(res.escalation_logs || []);
      if (res.settings?.primary_contact_phone && !testPhoneInput) {
        setTestPhoneInput(res.settings.primary_contact_phone);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load facility notification settings.');
    } finally {
      setLoading(false);
    }
  }, [facilityId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await api.updateFacilityNotificationSettings(facilityId, settings);
      setSettings(res.settings);
      setSuccessMsg('Facility notification routing and MobileSasa SMS settings saved.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save notification settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddRecipientPhone = () => {
    if (!settings) return;
    const normalized = normalizePhoneInput(newPhoneInput);
    if (!/^254[17]\d{8}$/.test(normalized)) {
      setErrorMsg('Enter a valid Kenyan mobile number (e.g. 0712345678 or 254712345678).');
      return;
    }
    setErrorMsg(null);
    if (!settings.sms_recipient_phones.includes(normalized)) {
      setSettings({
        ...settings,
        sms_recipient_phones: [...settings.sms_recipient_phones, normalized],
      });
    }
    setNewPhoneInput('');
  };

  const handleRemoveRecipientPhone = (phone: string) => {
    if (!settings) return;
    setSettings({
      ...settings,
      sms_recipient_phones: settings.sms_recipient_phones.filter((p) => p !== phone),
    });
  };

  const handleSendTest = async () => {
    setSendingTest(true);
    setTestFeedback(null);
    try {
      const res = await api.sendFacilityTestSms(facilityId, {
        phone: testPhoneInput.trim() || undefined,
        testMode: testSafeSimulation,
      });
      if (res.ok) {
        setTestFeedback({
          ok: true,
          message: `Test dispatched (${res.status || 'ACCEPTED'}) to ${res.recipient || 'designated contact'} via ${res.provider || 'MobileSasa'}. Zero PHI included.`,
        });
      } else {
        setTestFeedback({
          ok: false,
          message: res.error || `Dispatch did not succeed (${res.status || 'FAILED'}). Check MobileSasa configuration.`,
        });
      }
    } catch (err: any) {
      setTestFeedback({
        ok: false,
        message: err?.message || 'Test dispatch failed.',
      });
    } finally {
      setSendingTest(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
        Loading facility notification &amp; MobileSasa SMS configuration...
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-6 text-xs text-rose-800">
        {errorMsg || 'Unable to load notification settings for this facility.'}
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="facility-notification-settings">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                title="Back to settings"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <Bell className="w-4 h-4 text-slate-900" />
            <h2 className="text-base font-bold text-slate-900">
              Facility Notifications &amp; MobileSasa SMS Settings
            </h2>
          </div>
          <p className="text-xs text-slate-600">
            Configure scoped alerts for <strong className="text-slate-800">{facilityName || settings.facility_name || facilityId}</strong>. SMS alerts exclude patient names and clinical data.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reload</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Channel Master Toggles + Contacts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Channel Master Controls</h3>
          <div className="space-y-3 text-xs">
            <label className="flex items-start justify-between gap-3 p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
              <div>
                <div className="font-semibold text-slate-900">Real-Time In-App Notifications &amp; Banners</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Instant SSE alerts, header bell badge, and top priority banners for facility staff
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.in_app_enabled}
                onChange={(e) => setSettings({ ...settings, in_app_enabled: e.target.checked })}
                className="w-4 h-4 mt-0.5 rounded"
              />
            </label>

            <label className="flex items-start justify-between gap-3 p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
              <div>
                <div className="font-semibold text-slate-900">Automated MobileSasa SMS Alerts</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Non-blocking SMS notifications for confirmed bookings, urgent requests, and SLA escalations
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.sms_enabled}
                onChange={(e) => setSettings({ ...settings, sms_enabled: e.target.checked })}
                className="w-4 h-4 mt-0.5 rounded"
              />
            </label>

            <label className="flex items-start justify-between gap-3 p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
              <div>
                <div className="font-semibold text-slate-900">Subtle Clinical Alert Chime</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Plays a brief dual-tone audio alert when Critical or High priority tickets arrive
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.sound_alert_enabled}
                onChange={(e) => setSettings({ ...settings, sound_alert_enabled: e.target.checked })}
                className="w-4 h-4 mt-0.5 rounded"
              />
            </label>
          </div>
        </div>

        {/* Primary & Secondary Contacts */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Primary &amp; Secondary Escalation Contacts</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="space-y-2 p-3 border border-slate-200 rounded-lg bg-slate-50/50">
              <div className="font-bold text-slate-800">Primary Contact (L1 / Initial SMS)</div>
              <select
                value={settings.primary_contact_user_id || ''}
                onChange={(e) => {
                  const chosen = staff.find((s) => s.id === e.target.value);
                  setSettings({
                    ...settings,
                    primary_contact_user_id: e.target.value || undefined,
                    primary_contact_name: chosen?.name || settings.primary_contact_name,
                    primary_contact_phone: chosen?.phone || settings.primary_contact_phone,
                    primary_contact_email: chosen?.email || settings.primary_contact_email,
                  });
                }}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
              >
                <option value="">Select staff member...</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={settings.primary_contact_phone || ''}
                onChange={(e) => setSettings({ ...settings, primary_contact_phone: e.target.value })}
                placeholder="Primary SMS Phone (2547...)"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-xs"
              />
            </div>

            <div className="space-y-2 p-3 border border-slate-200 rounded-lg bg-slate-50/50">
              <div className="font-bold text-slate-800">Secondary Contact (10m Escalation)</div>
              <select
                value={settings.secondary_contact_user_id || ''}
                onChange={(e) => {
                  const chosen = staff.find((s) => s.id === e.target.value);
                  setSettings({
                    ...settings,
                    secondary_contact_user_id: e.target.value || undefined,
                    secondary_contact_name: chosen?.name || settings.secondary_contact_name,
                    secondary_contact_phone: chosen?.phone || settings.secondary_contact_phone,
                    secondary_contact_email: chosen?.email || settings.secondary_contact_email,
                  });
                }}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
              >
                <option value="">Select staff member...</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={settings.secondary_contact_phone || ''}
                onChange={(e) => setSettings({ ...settings, secondary_contact_phone: e.target.value })}
                placeholder="Secondary SMS Phone (2547...)"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-xs"
              />
            </div>
          </div>

          {/* Additional Facility SMS Numbers */}
          <div className="space-y-2 text-xs pt-1">
            <label className="font-semibold text-slate-700 block">
              Designated Facility SMS Recipient Phones (Scoped to This Facility Only)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newPhoneInput}
                onChange={(e) => setNewPhoneInput(e.target.value)}
                placeholder="e.g. 0712345678 or 254712345678"
                className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg font-mono text-xs"
              />
              <button
                type="button"
                onClick={handleAddRecipientPhone}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            {settings.sms_recipient_phones.length > 0 && (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {settings.sms_recipient_phones.map((phone) => (
                  <div key={phone} className="px-3 py-1.5 flex items-center justify-between">
                    <span className="font-mono text-slate-800">{phone}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveRecipientPhone(phone)}
                      className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                      aria-label={`Remove ${phone}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Category Toggles & Escalation Override */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Module Category Preferences</h3>
          <p className="text-xs text-slate-500">
            Enable or silence In-App and MobileSasa SMS alerts per operational module.
          </p>
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-3 font-semibold">Module Category</th>
                  <th className="py-2 px-3 font-semibold text-center">In-App</th>
                  <th className="py-2 px-3 font-semibold text-center">SMS (MobileSasa)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {MODULE_CATEGORIES.map((cat) => {
                  const row = settings.category_toggles?.[cat] || { in_app: true, sms: true };
                  return (
                    <tr key={cat}>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">{cat}</td>
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={row.in_app}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              category_toggles: {
                                ...settings.category_toggles,
                                [cat]: { ...row, in_app: e.target.checked },
                              },
                            })
                          }
                          className="w-4 h-4 rounded"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={row.sms}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              category_toggles: {
                                ...settings.category_toggles,
                                [cat]: { ...row, sms: e.target.checked },
                              },
                            })
                          }
                          className="w-4 h-4 rounded"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Escalation Timing Override */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-700" />
              <h3 className="text-sm font-bold text-slate-900">Unacknowledged Alert Escalation SLA</h3>
            </div>
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settings.escalation_override?.enabled)}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    escalation_override: {
                      enabled: e.target.checked,
                      reminder_minutes: settings.escalation_override?.reminder_minutes || 5,
                      secondary_minutes: settings.escalation_override?.secondary_minutes || 10,
                      admin_escalation_minutes: settings.escalation_override?.admin_escalation_minutes || 15,
                    },
                  })
                }
                className="w-4 h-4 rounded"
              />
              <span>Custom Facility Override</span>
            </label>
          </div>

          <p className="text-xs text-slate-500">
            Platform default: {globalRules[0]?.reminder_minutes ?? 5}m L1 Reminder ·{' '}
            {globalRules[0]?.secondary_minutes ?? 10}m Secondary Contact + SMS ·{' '}
            {globalRules[0]?.admin_escalation_minutes ?? 15}m Facility Admin CRITICAL + SMS.
          </p>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-[11px] text-slate-600 font-semibold mb-1">
                L1 Reminder (min)
              </label>
              <input
                type="number"
                min={1}
                disabled={!settings.escalation_override?.enabled}
                value={settings.escalation_override?.reminder_minutes ?? 5}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    escalation_override: {
                      enabled: Boolean(settings.escalation_override?.enabled),
                      reminder_minutes: Math.max(1, Number(e.target.value) || 5),
                      secondary_minutes: settings.escalation_override?.secondary_minutes ?? 10,
                      admin_escalation_minutes: settings.escalation_override?.admin_escalation_minutes ?? 15,
                    },
                  })
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 font-semibold mb-1">
                L2 Secondary (min)
              </label>
              <input
                type="number"
                min={2}
                disabled={!settings.escalation_override?.enabled}
                value={settings.escalation_override?.secondary_minutes ?? 10}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    escalation_override: {
                      enabled: Boolean(settings.escalation_override?.enabled),
                      reminder_minutes: settings.escalation_override?.reminder_minutes ?? 5,
                      secondary_minutes: Math.max(2, Number(e.target.value) || 10),
                      admin_escalation_minutes: settings.escalation_override?.admin_escalation_minutes ?? 15,
                    },
                  })
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 font-semibold mb-1">
                L3 Admin (min)
              </label>
              <input
                type="number"
                min={3}
                disabled={!settings.escalation_override?.enabled}
                value={settings.escalation_override?.admin_escalation_minutes ?? 15}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    escalation_override: {
                      enabled: Boolean(settings.escalation_override?.enabled),
                      reminder_minutes: settings.escalation_override?.reminder_minutes ?? 5,
                      secondary_minutes: settings.escalation_override?.secondary_minutes ?? 10,
                      admin_escalation_minutes: Math.max(3, Number(e.target.value) || 15),
                    },
                  })
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono disabled:bg-slate-100"
              />
            </div>
          </div>

          {/* Safe [TEST] Notification Trigger */}
          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Smartphone className="w-3.5 h-3.5 text-slate-700" />
              <span>Safe [TEST] In-App &amp; MobileSasa SMS Trigger (Zero PHI)</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="text"
                value={testPhoneInput}
                onChange={(e) => setTestPhoneInput(e.target.value)}
                placeholder="254712345678 (defaults to Primary)"
                className="flex-1 min-w-[180px] px-3 py-1.5 border border-slate-300 rounded-lg font-mono text-xs"
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={testSafeSimulation}
                  onChange={(e) => setTestSafeSimulation(e.target.checked)}
                  className="w-4 h-4 rounded"
                />
                <span>Safe Simulation</span>
              </label>
              <button
                type="button"
                disabled={sendingTest}
                onClick={handleSendTest}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sendingTest ? 'Sending...' : 'Trigger [TEST] Alert'}</span>
              </button>
            </div>
            {testFeedback && (
              <div
                className={`p-2.5 rounded-lg border text-[11px] ${
                  testFeedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {testFeedback.message}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Per-Practitioner Routing Table */}
      {professionals.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-slate-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Practitioner-Level Alert Preferences ({professionals.length})
            </h3>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-3 font-semibold">Practitioner</th>
                  <th className="py-2 px-3 font-semibold">Specialty</th>
                  <th className="py-2 px-3 font-semibold text-center">In-App</th>
                  <th className="py-2 px-3 font-semibold text-center">SMS</th>
                  <th className="py-2 px-3 font-semibold">Direct SMS Phone Override</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {professionals.map((doc) => {
                  const pref = settings.per_doctor_preferences?.[doc.id] || {
                    in_app: true,
                    sms: true,
                    phone: doc.phone || '',
                  };
                  return (
                    <tr key={doc.id}>
                      <td className="py-2 px-3 font-semibold text-slate-900">{doc.name}</td>
                      <td className="py-2 px-3 text-slate-600">{doc.specialty}</td>
                      <td className="py-2 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={pref.in_app}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              per_doctor_preferences: {
                                ...settings.per_doctor_preferences,
                                [doc.id]: { ...pref, in_app: e.target.checked },
                              },
                            })
                          }
                          className="w-4 h-4 rounded"
                        />
                      </td>
                      <td className="py-2 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={pref.sms}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              per_doctor_preferences: {
                                ...settings.per_doctor_preferences,
                                [doc.id]: { ...pref, sms: e.target.checked },
                              },
                            })
                          }
                          className="w-4 h-4 rounded"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={pref.phone ?? doc.phone ?? ''}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              per_doctor_preferences: {
                                ...settings.per_doctor_preferences,
                                [doc.id]: { ...pref, phone: e.target.value },
                              },
                            })
                          }
                          placeholder={doc.phone || '2547...'}
                          className="w-48 px-2.5 py-1 border border-slate-200 rounded font-mono text-xs"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Recent Escalation History */}
      {escalationLogs.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Recent Escalation Audit Trail</h3>
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-3 font-semibold">Timestamp</th>
                  <th className="py-2 px-3 font-semibold">Ref</th>
                  <th className="py-2 px-3 font-semibold">Level</th>
                  <th className="py-2 px-3 font-semibold">Target</th>
                  <th className="py-2 px-3 font-semibold">Channel</th>
                  <th className="py-2 px-3 font-semibold">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {escalationLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-800">{log.reference_number || log.notification_id}</td>
                    <td className="py-2 px-3 font-mono font-bold text-rose-700">L{log.escalation_level}</td>
                    <td className="py-2 px-3 text-slate-700">
                      {log.target_role}
                      {log.target_phone_masked ? ` · ${log.target_phone_masked}` : ''}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-600">{log.channel}</td>
                    <td className="py-2 px-3 text-slate-600">{log.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
