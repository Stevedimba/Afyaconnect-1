import React, { useState, useEffect } from 'react';
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  Radio,
  CreditCard,
  HeartPulse,
  Globe,
  RefreshCw,
  Clock,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react';
import { IntegrationHealthMetric } from '../../types';
import { api } from '../../services/api';
import { emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';

export const IntegrationHealthView: React.FC = () => {
  const [metrics, setMetrics] = useState<IntegrationHealthMetric[]>([]);
  const [sosDeliveryHealth, setSosDeliveryHealth] = useState<{
    summary: any;
    delivery_logs: any[];
    privacy_notice: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  useEffect(() => {
    loadHealth();
  }, []);

  const loadHealth = async () => {
    try {
      setLoading(true);
      const [data, sosHealth] = await Promise.all([
        api.getIntegrationHealth(),
        api.getSuperAdminSosDeliveryHealth().catch(() => null),
      ]);
      setMetrics(data);
      setSosDeliveryHealth(sosHealth);
    } catch (err) {
      console.error('Failed to load integration health', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = async (id: string) => {
    try {
      setRetryingId(id);
      await api.retryIntegration(id);
      await loadHealth();
      emitAppToast('Integration webhook retry triggered successfully. Delivery queue reconciled.', 'success');
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setRetryingId(null);
    }
  };

  const getChannelIcon = (channel: IntegrationHealthMetric['channel']) => {
    switch (channel) {
      case 'voice_did':
      case 'sms_gateway':
      case 'whatsapp_cloud':
        return <Radio className="w-4 h-4 text-blue-600" />;
      case 'mpesa_daraja':
        return <CreditCard className="w-4 h-4 text-emerald-600" />;
      case 'cdss_engine':
        return <HeartPulse className="w-4 h-4 text-purple-600" />;
      case 'dha_kdod':
        return <Globe className="w-4 h-4 text-teal-600" />;
      default:
        return <Activity className="w-4 h-4 text-slate-600" />;
    }
  };

  const getStatusBadge = (status: IntegrationHealthMetric['status']) => {
    switch (status) {
      case 'operational':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            OPERATIONAL
          </span>
        );
      case 'degraded':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
            <AlertTriangle className="w-3 h-3 text-amber-600" />
            DEGRADED
          </span>
        );
      case 'failing':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-800 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
            FAILING
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-4">
      {/* Header */}
      <div className="p-5 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base font-bold tracking-tight">
              External Integration Health & Gateway Telemetry
            </h2>
          </div>
          <p className="text-xs text-slate-300 mt-1">
            Real-time latency, webhook failure reconciliation & uptime monitoring for RP Digital, Safaricom Daraja, Meta WABA, CDSS & DHA KDOD.
          </p>
        </div>

        <button
          onClick={loadHealth}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg cursor-pointer transition-colors shadow-2xs self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Telemetry</span>
        </button>
      </div>

      {/* Grid of integrations */}
      <div className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-full py-8 text-center text-xs text-slate-500">Checking connector health...</div>
        ) : (
          metrics.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-slate-300 transition-all flex flex-col justify-between space-y-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {getChannelIcon(item.channel)}
                    <h3 className="font-bold text-slate-900 text-xs">{item.service_name}</h3>
                  </div>
                </div>

                <div className="text-[11px] text-slate-500 font-mono mt-1">
                  Provider: {item.provider}
                </div>

                <div className="mt-2.5">
                  {getStatusBadge(item.status)}
                </div>

                {item.last_error_message && (
                  <div className="p-2 mt-2 bg-amber-50 border border-amber-200 rounded text-[11px] text-amber-900 font-mono">
                    {item.last_error_message}
                  </div>
                )}
              </div>

              {/* Metrics table */}
              <div className="space-y-1.5 text-xs font-mono pt-2 border-t border-slate-200/80">
                <div className="flex items-center justify-between text-slate-600">
                  <span className="font-sans text-[11px]">24h Availability:</span>
                  <span className="font-bold text-slate-900">{item.uptime_24h}%</span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span className="font-sans text-[11px]">Avg API Latency:</span>
                  <span className="font-bold text-slate-900">{item.avg_latency_ms} ms</span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span className="font-sans text-[11px]">Daily Requests:</span>
                  <span className="text-slate-800">{item.requests_count.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span className="font-sans text-[11px]">Failed Webhooks:</span>
                  <span className={item.failed_webhooks_count > 0 ? 'text-rose-600 font-bold' : 'text-slate-800'}>
                    {item.failed_webhooks_count}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span className="font-sans text-[11px]">Pending Retries:</span>
                  <span className={item.pending_retries > 0 ? 'text-amber-600 font-bold' : 'text-slate-800'}>
                    {item.pending_retries}
                  </span>
                </div>
              </div>

              {/* Action */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[10px] text-slate-400 font-mono">
                  Success: {new Date(item.last_success_timestamp).toLocaleTimeString()}
                </span>

                {item.pending_retries > 0 ? (
                  <button
                    onClick={() => handleRetry(item.id)}
                    disabled={retryingId === item.id}
                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
                  >
                    {retryingId === item.id ? 'Retrying...' : 'Trigger Retry ➔'}
                  </button>
                ) : (
                  <span className="text-[10px] text-emerald-600 font-medium">Queue Healthy</span>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* SOS Notification Gateway Technical Health (Zero Clinical Notes / Zero Patient Identifiers) */}
      {sosDeliveryHealth && (
        <div className="px-5 pb-5 space-y-3 border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                SOS Emergency Notification Gateway Delivery Health
              </h3>
              <p className="text-[11px] text-slate-500">{sosDeliveryHealth.privacy_notice}</p>
            </div>
            <div className="flex flex-wrap gap-3 text-xs font-mono">
              <span>Attempts: <strong>{sosDeliveryHealth.summary?.total_notification_attempts ?? 0}</strong></span>
              <span className="text-emerald-700">Delivered: <strong>{sosDeliveryHealth.summary?.delivered_count ?? 0}</strong></span>
              <span className="text-rose-700">Failed: <strong>{sosDeliveryHealth.summary?.failed_count ?? 0}</strong></span>
              <span className="text-amber-700">SMS Fallbacks: <strong>{sosDeliveryHealth.summary?.fallback_triggered_count ?? 0}</strong></span>
            </div>
          </div>
          {(sosDeliveryHealth.delivery_logs || []).length > 0 && (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <th className="py-2 px-3">SOS Ref</th>
                    <th className="py-2 px-3">Facility</th>
                    <th className="py-2 px-3">Channel</th>
                    <th className="py-2 px-3">Recipient Role</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Fallback</th>
                    <th className="py-2 px-3">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sosDeliveryHealth.delivery_logs.slice(0, 15).map((log, idx) => (
                    <tr key={`${log.incident_reference}-${idx}`}>
                      <td className="py-2 px-3 font-mono font-semibold">{log.incident_reference}</td>
                      <td className="py-2 px-3">{log.facility_name}</td>
                      <td className="py-2 px-3 uppercase font-mono">{log.channel}</td>
                      <td className="py-2 px-3">{log.recipient_role}</td>
                      <td className={`py-2 px-3 font-bold uppercase ${log.status === 'delivered' ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {log.status}
                      </td>
                      <td className="py-2 px-3">{log.fallback_triggered ? `Yes (${log.fallback_channel || 'sms'})` : 'No'}</td>
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-500">{new Date(log.sent_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
