import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  FileText,
  Printer,
  ArrowLeft,
  Clock,
  Calendar,
  BookOpen,
  Building2,
  Mail,
  Phone,
  Globe,
  RefreshCw,
} from 'lucide-react';
import {
  ComplianceSettings,
  LegalDocumentSlug,
  LegalDocumentSummary,
  LegalDocumentVersion,
} from '../../types';
import { api } from '../../services/api';
import {
  DEFAULT_COMPLIANCE_SETTINGS,
  getDefaultPolicyBySlug,
  renderPolicyTextWithSettings,
} from '../../data/defaultLegalPolicies';

interface PublicLegalPageProps {
  slug: LegalDocumentSlug;
  onNavigateSlug: (slug: LegalDocumentSlug) => void;
  onBack: () => void;
}

const SLUG_LABELS: Record<LegalDocumentSlug, { title: string; short: string }> = {
  'privacy-policy': { title: 'Privacy Policy', short: 'Privacy Policy' },
  'terms-of-service': { title: 'Terms of Service', short: 'Terms of Service' },
  'return-refund-policy': {
    title: 'Return, Cancellation and Refund Policy',
    short: 'Return & Refund Policy',
  },
  'facility-partner-terms': {
    title: 'Facility & Pharmacy Partner Terms',
    short: 'Partner Terms',
  },
  'facility-privacy-policy': {
    title: 'Facility Privacy & Data Notice',
    short: 'Facility Privacy',
  },
  'patient-privacy-notice': {
    title: 'Patient Privacy Notice',
    short: 'Patient Privacy',
  },
  'patient-consent-policy': {
    title: 'Patient Consent Policy',
    short: 'Patient Consent',
  },
  'provider-dpa': {
    title: 'Healthcare Provider Data Processing Agreement (DPA)',
    short: 'Provider DPA',
  },
  'sub-processor-register': {
    title: 'Schedule 1: Sub-Processor Register',
    short: 'Sub-Processors',
  },
  'data-retention-policy': {
    title: 'Data Retention & Disposal Policy',
    short: 'Data Retention',
  },
  'data-breach-policy': {
    title: 'Personal Data Breach Management Policy',
    short: 'Breach Policy',
  },
};

export const PublicLegalPage: React.FC<PublicLegalPageProps> = ({
  slug,
  onNavigateSlug,
  onBack,
}) => {
  const fallback = getDefaultPolicyBySlug(slug);
  const [summary, setSummary] = useState<LegalDocumentSummary | undefined>(fallback.summary);
  const [doc, setDoc] = useState<LegalDocumentVersion>(fallback.version);
  const [settings, setSettings] = useState<ComplianceSettings>(DEFAULT_COMPLIANCE_SETTINGS);
  const [versionHistory, setVersionHistory] = useState<
    Array<{
      id: string;
      version: string;
      status: string;
      effective_date: string;
      last_updated_date: string;
      change_summary: string;
      published_at?: string;
      approved_by_name?: string;
    }>
  >([]);
  const [selectedVersion, setSelectedVersion] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedVersion('');
    fetchPolicy(slug, undefined);
  }, [slug]);

  const fetchPolicy = async (targetSlug: LegalDocumentSlug, version?: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.getPublicLegalDocument(targetSlug, version);
      if (res?.document) {
        setDoc(res.document);
        setSummary(res.summary);
        setSettings(res.settings || DEFAULT_COMPLIANCE_SETTINGS);
        setVersionHistory(res.version_history || []);
        setSelectedVersion(res.document.version);
      }
    } catch (err: any) {
      const fb = getDefaultPolicyBySlug(targetSlug);
      setDoc(fb.version);
      setSummary(fb.summary);
      setSettings(DEFAULT_COMPLIANCE_SETTINGS);
      setVersionHistory([
        {
          id: fb.version.id,
          version: fb.version.version,
          status: fb.version.status,
          effective_date: fb.version.effective_date,
          last_updated_date: fb.version.last_updated_date,
          change_summary: fb.version.change_summary,
          published_at: fb.version.published_at,
          approved_by_name: fb.version.approved_by_name,
        },
      ]);
      setSelectedVersion(fb.version.version);
      setLoadError(null);
    } finally {
      setLoading(false);
    }
  };

  const handleVersionChange = (ver: string) => {
    setSelectedVersion(ver);
    fetchPolicy(slug, ver);
  };

  const renderText = (raw: string) => renderPolicyTextWithSettings(raw, settings);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col print:bg-white">
      {/* Top Healthcare Header (hidden neatly when printing nav controls) */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 print:static print:border-b">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap print:hidden"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to AfyaConnect</span>
            </button>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 px-1.5 py-0.5 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
                <img
                  src="/assets/aistudio/Klinik-Telehealth-LOGO_61b54137.webp"
                  alt="Klinik Telehealth"
                  decoding="async"
                  className="h-7 w-auto object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="font-bold text-slate-900 tracking-tight text-sm sm:text-base truncate">
                  Afya<span className="text-[#00A3FF]">Connect</span> Legal &amp; Trust Center
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  Powered by Klinik Telehealth · Republic of Kenya
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Print / Save PDF</span>
              <span className="sm:hidden">Print</span>
            </button>
          </div>
        </div>

        {/* Policy Navigation Bar */}
        <div className="bg-slate-900 text-white print:hidden">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-1.5 overflow-x-auto py-2 text-xs">
            {(Object.keys(SLUG_LABELS) as LegalDocumentSlug[]).map((key) => {
              const active = slug === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onNavigateSlug(key)}
                  className={`px-3.5 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#00A3FF] text-white'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {SLUG_LABELS[key].title}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
        {loadError && (
          <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
            {loadError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Rail: Section Index & Version Selector */}
          <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-28 print:hidden">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 uppercase tracking-wider">
                <Clock className="w-3.5 h-3.5 text-[#00A3FF]" />
                <span>Document Metadata &amp; Versions</span>
              </div>

              <div className="space-y-2 text-xs border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Status</span>
                  <span className="font-mono font-bold text-emerald-700 uppercase">
                    {doc.status}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Version</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    v{doc.version}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Effective Date</span>
                  <span className="font-mono font-medium text-slate-800 tabular-nums">
                    {doc.effective_date}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Last Updated</span>
                  <span className="font-mono font-medium text-slate-800 tabular-nums">
                    {doc.last_updated_date}
                  </span>
                </div>
                {doc.approved_by_name && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Approved By</span>
                    <span className="font-medium text-slate-800 text-right truncate">
                      {doc.approved_by_name}
                    </span>
                  </div>
                )}
              </div>

              <a
                href={doc.pdf_url || summary?.pdf_url || `/api/legal/documents/${slug}/pdf?version=${encodeURIComponent(doc.version)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Download Official PDF</span>
              </a>

              {versionHistory.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <label
                    htmlFor="policy-version-select"
                    className="block text-[11px] font-semibold text-slate-600"
                  >
                    Inspect Version History
                  </label>
                  <select
                    id="policy-version-select"
                    value={selectedVersion || doc.version}
                    onChange={(e) => handleVersionChange(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#00A3FF]"
                  >
                    {versionHistory.map((v) => (
                      <option key={v.id} value={v.version}>
                        v{v.version} ({v.status.toUpperCase()}) · Effective {v.effective_date}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Section Contents Navigation */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 uppercase tracking-wider">
                <BookOpen className="w-3.5 h-3.5 text-[#00A3FF]" />
                <span>Table of Contents</span>
              </div>
              <nav className="space-y-1 max-h-[45dvh] overflow-y-auto pr-1">
                {doc.sections.map((sec) => (
                  <a
                    key={sec.id}
                    href={`#section-${sec.id}`}
                    className="block px-2.5 py-1.5 rounded-lg text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                  >
                    <span className="font-mono font-semibold text-slate-400 mr-1.5">
                      {sec.number}.
                    </span>
                    <span>{sec.title}</span>
                  </a>
                ))}
              </nav>
            </div>

            {/* Operator & DPO Contact Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Building2 className="w-4 h-4 text-emerald-600" />
                <span>Platform Operator &amp; DPO Notice</span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                <strong>Entity:</strong> {settings.registered_legal_entity}
              </p>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                <strong>Address:</strong> {settings.registered_office_address}
              </p>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                <strong>DPO:</strong> {settings.dpo_name_or_title} ({settings.dpo_email})
              </p>
              <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                Support: {settings.support_email} · {settings.support_phone}
              </p>
            </div>
          </aside>

          {/* Main Policy Article */}
          <article className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6 print:border-0 print:p-0">
            <div className="pb-5 border-b border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  AfyaConnect Platform Governance · Jurisdiction: {summary?.jurisdiction || 'Republic of Kenya'}
                </span>
                <span className="font-mono tabular-nums text-[11px] bg-slate-100 px-2.5 py-1 rounded border border-slate-200 text-slate-700">
                  Version {doc.version} · {doc.status.toUpperCase()}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                {doc.document_title}
              </h1>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 pt-1">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <strong>Effective Date:</strong> {doc.effective_date}
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <strong>Last Updated:</strong> {doc.last_updated_date}
                </span>
              </div>

              {doc.change_summary && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                  <strong className="text-slate-900">Version Summary:</strong> {doc.change_summary}
                </div>
              )}

              {loading && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Syncing latest published policy version...</span>
                </div>
              )}
            </div>

            {/* Policy Sections */}
            <div className="space-y-7">
              {doc.sections.map((section) => (
                <section
                  key={section.id}
                  id={`section-${section.id}`}
                  className="scroll-mt-32 space-y-3"
                >
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-baseline gap-2">
                    <span className="font-mono text-sm text-[#00A3FF]">{section.number}.</span>
                    <span>{section.title}</span>
                  </h2>

                  {section.content && (
                    <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                      {renderText(section.content)}
                    </p>
                  )}

                  {section.bullets && section.bullets.length > 0 && (
                    <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 leading-relaxed">
                      {section.bullets.map((b, i) => (
                        <li key={i}>{renderText(b)}</li>
                      ))}
                    </ul>
                  )}

                  {section.subsections && section.subsections.length > 0 && (
                    <div className="space-y-3 pt-1">
                      {section.subsections.map((sub, sIdx) => (
                        <div
                          key={sIdx}
                          className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2"
                        >
                          <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                            {sub.subtitle}
                          </h3>
                          {sub.content && (
                            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                              {renderText(sub.content)}
                            </p>
                          )}
                          {sub.bullets && sub.bullets.length > 0 && (
                            <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-700 leading-relaxed">
                              {sub.bullets.map((sb, bi) => (
                                <li key={bi}>{renderText(sb)}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>

            {/* Version History Log Table */}
            {versionHistory.length > 0 && (
              <div className="pt-6 border-t border-slate-200 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-slate-500" />
                  <span>Published Version History</span>
                </h2>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                      <tr>
                        <th className="px-3.5 py-2.5">Version</th>
                        <th className="px-3.5 py-2.5">Status</th>
                        <th className="px-3.5 py-2.5">Effective Date</th>
                        <th className="px-3.5 py-2.5">Summary</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {versionHistory.map((vh) => (
                        <tr key={vh.id} className="hover:bg-slate-50">
                          <td className="px-3.5 py-2 font-mono font-bold tabular-nums">
                            v{vh.version}
                          </td>
                          <td className="px-3.5 py-2 uppercase font-mono text-[11px]">
                            {vh.status}
                          </td>
                          <td className="px-3.5 py-2 font-mono tabular-nums">
                            {vh.effective_date}
                          </td>
                          <td className="px-3.5 py-2 text-slate-600">{vh.change_summary}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </article>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-5 text-xs text-slate-500 print:hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-center sm:text-left">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Built with Kenya healthcare privacy and regulatory requirements in mind.
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 text-[11px]">
            <span className="inline-flex items-center gap-1">
              <Mail className="w-3 h-3" /> {settings.support_email}
            </span>
            <span className="inline-flex items-center gap-1">
              <Phone className="w-3 h-3" /> {settings.support_phone}
            </span>
            <span className="inline-flex items-center gap-1">
              <Globe className="w-3 h-3" /> {settings.website_url}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default PublicLegalPage;
