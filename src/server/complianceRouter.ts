import express, { Request, Response } from 'express';
import { storageManager } from './storage.ts';
import {
  AuditLog,
  ComplianceNotification,
  ComplianceSettings,
  ComplianceSupportingDocument,
  ConsentPolicyType,
  DeliveryIncident,
  DeliveryIncidentType,
  LegalDocumentSlug,
  LegalDocumentVersion,
  PaymentRecipientType,
  PharmacyComplianceProfile,
  PharmacyComplianceStatus,
  PrivacyRequest,
  PrivacyRequestType,
  RefundTransaction,
  ReturnRequest,
  ReturnRequestCategory,
  ReturnRequestStatus,
  Role,
  UserConsentRecord,
  UserSession,
} from '../types/index.ts';
import {
  DEFAULT_COMPLIANCE_SETTINGS,
  DEFAULT_LEGAL_DOCUMENT_SUMMARIES,
  DEFAULT_LEGAL_DOCUMENT_VERSIONS,
  renderPolicyTextWithSettings,
} from '../data/defaultLegalPolicies.ts';
import { validateFileUploadPayload } from './securityMiddleware.ts';

export const complianceRouter = express.Router();

interface AuthedReq extends Request {
  user?: UserSession;
}

const VALID_SLUGS: LegalDocumentSlug[] = [
  'privacy-policy',
  'terms-of-service',
  'return-refund-policy',
  'facility-partner-terms',
  'facility-privacy-policy',
];

const QUALITY_INCIDENT_CATEGORIES: ReturnRequestCategory[] = [
  'incorrect_product',
  'damaged_product',
  'expired_product',
  'defective_product',
  'suspected_counterfeit',
  'quality_concern',
];

const DELIVERY_INCIDENT_TYPES: DeliveryIncidentType[] = [
  'order_not_delivered',
  'wrong_recipient',
  'wrong_delivery_address',
  'damaged_package',
  'tampered_package',
  'missing_package',
  'delivery_delay',
  'customer_unavailable',
  'courier_misconduct',
];

const PRIVACY_REQUEST_TYPES: PrivacyRequestType[] = [
  'access_data',
  'correct_data',
  'delete_data',
  'withdraw_consent',
  'restrict_processing',
  'data_portability',
  'privacy_complaint',
];

function getCollections() {
  const db = storageManager.getState();
  if (!db.legalDocuments || db.legalDocuments.length === 0) {
    db.legalDocuments = JSON.parse(JSON.stringify(DEFAULT_LEGAL_DOCUMENT_SUMMARIES));
  } else {
    for (const defDoc of DEFAULT_LEGAL_DOCUMENT_SUMMARIES) {
      if (!db.legalDocuments.some((d) => d.slug === defDoc.slug)) {
        db.legalDocuments.push(JSON.parse(JSON.stringify(defDoc)));
      }
    }
  }
  if (!db.legalDocumentVersions || db.legalDocumentVersions.length === 0) {
    db.legalDocumentVersions = JSON.parse(JSON.stringify(DEFAULT_LEGAL_DOCUMENT_VERSIONS));
  } else {
    for (const defVer of DEFAULT_LEGAL_DOCUMENT_VERSIONS) {
      if (!db.legalDocumentVersions.some((v) => v.slug === defVer.slug && v.version === defVer.version)) {
        db.legalDocumentVersions.push(JSON.parse(JSON.stringify(defVer)));
      }
    }
  }
  if (!db.userConsents) db.userConsents = [];
  if (!db.pharmacyComplianceProfiles) db.pharmacyComplianceProfiles = [];
  if (!db.complianceDocuments) db.complianceDocuments = [];
  if (!db.returnRequests) db.returnRequests = [];
  if (!db.refundTransactions) db.refundTransactions = [];
  if (!db.deliveryIncidents) db.deliveryIncidents = [];
  if (!db.privacyRequests) db.privacyRequests = [];
  if (!db.complianceSettings) db.complianceSettings = { ...DEFAULT_COMPLIANCE_SETTINGS };
  if (!db.complianceNotifications) db.complianceNotifications = [];
  return db;
}

function resolveAuthenticatedUser(req: AuthedReq): UserSession | undefined {
  if (req.user) return req.user;
  const db = getCollections();
  const authHeader = req.headers['authorization'] as string | undefined;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7).trim();
    const tokenUser = db.users.find((u) => token.includes(u.id) || (u as any).session_token === token);
    if (tokenUser) return tokenUser;
  }
  const reqUserId = req.headers['x-user-id'] as string | undefined;
  if (reqUserId) {
    const matched = db.users.find((u) => u.id === reqUserId);
    if (matched) return matched;
  }
  return undefined;
}

function appendComplianceAudit(
  pharmacyId: string,
  user: { id: string; name: string; role: Role },
  event: AuditLog['event'],
  severity: AuditLog['severity'],
  details: string,
  ip = '127.0.0.1'
) {
  const db = getCollections();
  const pharmacy = db.pharmacies.find((p) => p.id === pharmacyId);
  db.auditLogs.unshift({
    id: `audit-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    pharmacy_id: pharmacyId || 'klinik_platform',
    pharmacy_name: pharmacy ? pharmacy.name : 'Klinik Telehealth Platform',
    user_id: user.id,
    user_name: user.name,
    user_role: user.role,
    event,
    severity,
    details,
    timestamp: new Date().toISOString(),
    ip_address: ip,
  });
}

function addComplianceNotification(input: Omit<ComplianceNotification, 'id' | 'is_read' | 'created_at'>) {
  const db = getCollections();
  const notif: ComplianceNotification = {
    id: `cnotif-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    is_read: false,
    created_at: new Date().toISOString(),
    ...input,
  };
  db.complianceNotifications!.unshift(notif);
  if (db.complianceNotifications!.length > 300) {
    db.complianceNotifications!.length = 300;
  }
  return notif;
}

function renderVersionWithSettings(version: LegalDocumentVersion, settings: ComplianceSettings): LegalDocumentVersion {
  return {
    ...version,
    sections: version.sections.map((sec) => ({
      ...sec,
      title: renderPolicyTextWithSettings(sec.title, settings),
      content: renderPolicyTextWithSettings(sec.content, settings),
      bullets: sec.bullets?.map((b) => renderPolicyTextWithSettings(b, settings)),
      subsections: sec.subsections?.map((sub) => ({
        subtitle: renderPolicyTextWithSettings(sub.subtitle, settings),
        content: renderPolicyTextWithSettings(sub.content, settings),
        bullets: sub.bullets?.map((b) => renderPolicyTextWithSettings(b, settings)),
      })),
    })),
  };
}

// ==========================================
// 1. PUBLIC LEGAL PAGES & DOCUMENT ENDPOINTS (No login required)
// ==========================================

complianceRouter.get('/api/legal/documents', (_req: Request, res: Response) => {
  const db = getCollections();
  const settings = db.complianceSettings || DEFAULT_COMPLIANCE_SETTINGS;
  const documents = (db.legalDocuments || []).map((doc) => {
    const publishedVersions = (db.legalDocumentVersions || [])
      .filter((v) => v.slug === doc.slug && v.status === 'published')
      .sort((a, b) => new Date(b.published_at || b.created_at).getTime() - new Date(a.published_at || a.created_at).getTime());
    const live = publishedVersions[0];
    return {
      ...doc,
      current_version: live?.version || doc.current_version,
      effective_date: live?.effective_date || doc.effective_date,
      last_updated_date: live?.last_updated_date || doc.last_updated_date,
    };
  });

  res.json({
    success: true,
    documents,
    settings,
  });
});

complianceRouter.get('/api/legal/documents/:slug', (req: Request, res: Response) => {
  const slug = req.params.slug as LegalDocumentSlug;
  if (!VALID_SLUGS.includes(slug)) {
    return res.status(404).json({ error: 'Requested legal document not found.' });
  }

  const db = getCollections();
  const settings = db.complianceSettings || DEFAULT_COMPLIANCE_SETTINGS;
  const summary = (db.legalDocuments || []).find((d) => d.slug === slug);

  // Security & Compliance: Never expose 'draft' versions to public endpoint
  const publicVersions = (db.legalDocumentVersions || [])
    .filter((v) => v.slug === slug && (v.status === 'published' || v.status === 'archived'))
    .sort((a, b) => new Date(b.published_at || b.created_at).getTime() - new Date(a.published_at || a.created_at).getTime());

  const requestedVersion = req.query.version as string | undefined;
  const activeVersion =
    (requestedVersion ? publicVersions.find((v) => v.version === requestedVersion) : undefined) ||
    publicVersions.find((v) => v.status === 'published') ||
    publicVersions[0];

  if (!activeVersion) {
    return res.status(404).json({ error: 'No published version exists for this legal document.' });
  }

  res.json({
    success: true,
    summary,
    document: renderVersionWithSettings(activeVersion, settings),
    version_history: publicVersions.map((v) => ({
      id: v.id,
      version: v.version,
      status: v.status,
      effective_date: v.effective_date,
      last_updated_date: v.last_updated_date,
      change_summary: v.change_summary,
      published_at: v.published_at,
      approved_by_name: v.approved_by_name,
    })),
    settings,
  });
});

complianceRouter.get('/api/legal/reconsent-status', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required to check re-consent status.' });
  }
  const db = getCollections();
  const pending: Array<{
    slug: LegalDocumentSlug;
    policy_type: ConsentPolicyType;
    title: string;
    required_version: string;
    change_summary: string;
    published_at?: string;
  }> = [];

  const slugToPolicyType: Record<LegalDocumentSlug, ConsentPolicyType> = {
    'privacy-policy': 'privacy_policy',
    'terms-of-service': 'terms_of_service',
    'return-refund-policy': 'return_refund_policy',
    'facility-partner-terms': 'facility_partner_terms',
    'facility-privacy-policy': 'facility_privacy_policy',
  };

  const isPatientOrCourier = user.role === 'patient' || user.role === 'courier';

  for (const doc of db.legalDocuments || []) {
    if (isPatientOrCourier && (doc.slug === 'facility-partner-terms' || doc.slug === 'facility-privacy-policy')) {
      continue;
    }
    const live = (db.legalDocumentVersions || []).find(
      (v) => v.slug === doc.slug && v.status === 'published'
    );
    if (!live || !live.requires_reconsent) continue;
    const pType = slugToPolicyType[doc.slug];
    const hasAccepted = (db.userConsents || []).some(
      (c) =>
        (c.user_id === user.id || (user.associated_patient_id && c.customer_id === user.associated_patient_id)) &&
        c.policy_type === pType &&
        c.policy_version === live.version &&
        c.consent_status === 'granted'
    );
    if (!hasAccepted) {
      pending.push({
        slug: doc.slug,
        policy_type: pType,
        title: doc.title,
        required_version: live.version,
        change_summary: live.change_summary,
        published_at: live.published_at,
      });
    }
  }

  res.json({
    success: true,
    requires_reconsent: pending.length > 0,
    pending_policies: pending,
  });
});

// ==========================================
// 2. CUSTOMER CONSENT MANAGEMENT (Append-Only Immutable Records)
// ==========================================

complianceRouter.post('/api/consents', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  const db = getCollections();
  const {
    user_id,
    customer_id,
    user_name,
    user_email,
    user_phone,
    source = 'registration',
    order_or_ticket_id,
    consents,
    policy_type,
    policy_version,
    consent_purpose,
    marketing_consent = false,
  } = req.body;

  const effectiveUserId = user?.id || user_id;
  if (!effectiveUserId) {
    return res.status(401).json({ error: 'Valid user identification is required to record consent.' });
  }

  // Prevent impersonation: non-superadmin users can only log consents for themselves
  if (user && user.role !== 'superadmin' && user_id && user_id !== user.id) {
    return res.status(403).json({ error: 'Forbidden: Cannot record consent on behalf of another user.' });
  }

  const itemsToRecord: Array<{
    policy_type: ConsentPolicyType;
    policy_version?: string;
    consent_purpose?: string;
    marketing_consent?: boolean;
  }> = Array.isArray(consents)
    ? consents
    : policy_type
    ? [{ policy_type, policy_version, consent_purpose, marketing_consent }]
    : [];

  if (itemsToRecord.length === 0) {
    return res.status(400).json({ error: 'At least one consent item (policy_type or consents array) is required.' });
  }

  const now = new Date().toISOString();
  const createdRecords: UserConsentRecord[] = [];

  for (const item of itemsToRecord) {
    const slugMap: Partial<Record<ConsentPolicyType, LegalDocumentSlug>> = {
      terms_of_service: 'terms-of-service',
      privacy_policy: 'privacy-policy',
      return_refund_policy: 'return-refund-policy',
      facility_partner_terms: 'facility-partner-terms',
      facility_privacy_policy: 'facility-privacy-policy',
    };
    const matchedDoc = slugMap[item.policy_type]
      ? (db.legalDocuments || []).find((d) => d.slug === slugMap[item.policy_type])
      : undefined;

    const record: UserConsentRecord = {
      id: `cons-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
      user_id: effectiveUserId,
      customer_id: customer_id || user?.associated_patient_id,
      user_name: user_name || user?.name,
      user_email: user_email || user?.email,
      user_phone: user_phone || user?.phone,
      policy_type: item.policy_type,
      policy_version: item.policy_version || matchedDoc?.current_version || '1.0',
      consent_purpose:
        item.consent_purpose ||
        (item.policy_type === 'marketing_communications'
          ? 'Optional health tips, refill offers & promotional updates'
          : 'Core platform service, prescription processing & healthcare order fulfillment'),
      consent_status: 'granted',
      marketing_consent: item.policy_type === 'marketing_communications' ? Boolean(item.marketing_consent ?? true) : Boolean(item.marketing_consent),
      source,
      order_or_ticket_id,
      ip_address: req.ip || '127.0.0.1',
      user_agent: (req.headers['user-agent'] as string) || 'AfyaConnect Client',
      accepted_at: now,
    };
    db.userConsents!.unshift(record);
    createdRecords.push(record);
  }

  appendComplianceAudit(
    user?.pharmacy_id || 'klinik_platform',
    {
      id: effectiveUserId,
      name: user_name || user?.name || 'AfyaConnect User',
      role: user?.role || 'patient',
    },
    'CONSENT_GRANTED',
    'info',
    `Recorded ${createdRecords.length} consent record(s) via ${source}: ${createdRecords.map((r) => `${r.policy_type} v${r.policy_version}`).join(', ')}`,
    req.ip || '127.0.0.1'
  );

  storageManager.saveImmediate();
  res.status(201).json({ success: true, consents: createdRecords });
});

complianceRouter.post('/api/consents/withdraw', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required to withdraw consent.' });
  }
  const db = getCollections();
  const { policy_type = 'marketing_communications', reason = 'User withdrew consent via privacy controls' } = req.body;
  const now = new Date().toISOString();

  // Append-only immutable withdrawal record (never deletes or overwrites historical acceptances)
  const withdrawal: UserConsentRecord = {
    id: `cons-wd-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    user_id: user.id,
    customer_id: user.associated_patient_id,
    user_name: user.name,
    user_email: user.email,
    user_phone: user.phone,
    policy_type,
    policy_version: '1.0',
    consent_purpose: `Consent withdrawal: ${reason}`,
    consent_status: 'withdrawn',
    marketing_consent: false,
    source: 'profile',
    ip_address: req.ip || '127.0.0.1',
    user_agent: (req.headers['user-agent'] as string) || 'AfyaConnect Client',
    accepted_at: now,
    withdrawn_at: now,
  };
  db.userConsents!.unshift(withdrawal);

  if (policy_type === 'marketing_communications') {
    const pt = db.patients.find((p) => p.id === user.associated_patient_id || p.email === user.email);
    if (pt && pt.consent) {
      pt.consent.marketing_consent = false;
      pt.consent.whatsapp_consent = false;
    }
  }

  appendComplianceAudit(
    'klinik_platform',
    { id: user.id, name: user.name, role: user.role },
    'CONSENT_WITHDRAWN',
    'info',
    `User ${user.name} (${user.id}) withdrew consent for ${policy_type}. Reason: ${reason}`,
    req.ip || '127.0.0.1'
  );

  storageManager.saveImmediate();
  res.status(201).json({ success: true, withdrawal });
});

complianceRouter.get('/api/consents/my', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const db = getCollections();
  const mine = (db.userConsents || []).filter(
    (c) => c.user_id === user.id || (user.associated_patient_id && c.customer_id === user.associated_patient_id)
  );
  res.json({ success: true, consents: mine });
});

complianceRouter.get('/api/compliance/consents', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Forbidden: Only Klinik SuperAdmin can access the global Consent Register.' });
  }
  const db = getCollections();
  const { policy_type, source, q } = req.query;
  let records = [...(db.userConsents || [])];
  if (policy_type && policy_type !== 'all') {
    records = records.filter((r) => r.policy_type === policy_type);
  }
  if (source && source !== 'all') {
    records = records.filter((r) => r.source === source);
  }
  if (q) {
    const query = (q as string).toLowerCase();
    records = records.filter(
      (r) =>
        (r.user_name || '').toLowerCase().includes(query) ||
        (r.user_email || '').toLowerCase().includes(query) ||
        (r.user_phone || '').toLowerCase().includes(query) ||
        r.user_id.toLowerCase().includes(query)
    );
  }
  res.json({ success: true, consents: records });
});

// ==========================================
// 3. SUPERADMIN POLICY MANAGEMENT & COMPLIANCE SETTINGS
// ==========================================

complianceRouter.get('/api/compliance/policies', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Forbidden: SuperAdmin clearance required for Policy Lifecycle Management.' });
  }
  const db = getCollections();
  res.json({
    success: true,
    documents: db.legalDocuments,
    versions: db.legalDocumentVersions,
    settings: db.complianceSettings,
  });
});

complianceRouter.post('/api/compliance/policies/:slug/draft', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Forbidden: Only SuperAdmin can author legal policy drafts.' });
  }
  const slug = req.params.slug as LegalDocumentSlug;
  if (!VALID_SLUGS.includes(slug)) {
    return res.status(400).json({ error: 'Invalid legal document slug.' });
  }

  const db = getCollections();
  const {
    version,
    document_title,
    effective_date,
    last_updated_date,
    change_summary = '',
    is_material_change = false,
    requires_reconsent = false,
    sections,
  } = req.body;

  if (!version || !Array.isArray(sections) || sections.length === 0) {
    return res.status(400).json({ error: 'Version label and policy sections array are required.' });
  }

  const summary = (db.legalDocuments || []).find((d) => d.slug === slug);
  const now = new Date().toISOString();
  const existingDraft = (db.legalDocumentVersions || []).find(
    (v) => v.slug === slug && v.status === 'draft' && v.version === version
  );

  if (existingDraft) {
    existingDraft.document_title = document_title || existingDraft.document_title;
    existingDraft.effective_date = effective_date || existingDraft.effective_date;
    existingDraft.last_updated_date = last_updated_date || now.slice(0, 10);
    existingDraft.change_summary = change_summary;
    existingDraft.is_material_change = Boolean(is_material_change);
    existingDraft.requires_reconsent = Boolean(requires_reconsent);
    existingDraft.sections = sections;
    appendComplianceAudit(
      'klinik_platform',
      { id: user.id, name: user.name, role: user.role },
      'LEGAL_POLICY_DRAFT_SAVED',
      'info',
      `Updated draft v${existingDraft.version} for ${slug}.`,
      req.ip || '127.0.0.1'
    );
    storageManager.saveImmediate();
    return res.json({ success: true, version: existingDraft });
  }

  const newDraft: LegalDocumentVersion = {
    id: `ver-${slug}-${Date.now()}`,
    slug,
    document_title: document_title || summary?.title || slug,
    version: version.trim(),
    status: 'draft',
    effective_date: effective_date || now.slice(0, 10),
    last_updated_date: last_updated_date || now.slice(0, 10),
    change_summary,
    is_material_change: Boolean(is_material_change),
    requires_reconsent: Boolean(requires_reconsent),
    sections,
    created_at: now,
  };
  db.legalDocumentVersions!.unshift(newDraft);

  appendComplianceAudit(
    'klinik_platform',
    { id: user.id, name: user.name, role: user.role },
    'LEGAL_POLICY_DRAFT_SAVED',
    'info',
    `Saved new draft v${newDraft.version} for ${slug}.`,
    req.ip || '127.0.0.1'
  );

  storageManager.saveImmediate();
  res.status(201).json({ success: true, version: newDraft });
});

complianceRouter.post('/api/compliance/policies/:slug/publish', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Forbidden: Only SuperAdmin can publish legal policy versions.' });
  }
  const slug = req.params.slug as LegalDocumentSlug;
  const { version_id, confirm_publish } = req.body;
  if (!confirm_publish) {
    return res.status(400).json({ error: 'Explicit publish confirmation (confirm_publish: true) is required before activating a legal policy version.' });
  }

  const db = getCollections();
  const target = (db.legalDocumentVersions || []).find((v) => v.id === version_id && v.slug === slug);
  if (!target) {
    return res.status(404).json({ error: 'Target legal policy draft version not found.' });
  }

  const now = new Date().toISOString();
  // Archive previous live versions
  (db.legalDocumentVersions || []).forEach((v) => {
    if (v.slug === slug && v.id !== target.id && v.status === 'published') {
      v.status = 'archived';
    }
  });

  target.status = 'published';
  target.approved_by_id = user.id;
  target.approved_by_name = user.name;
  target.published_at = now;
  target.last_updated_date = now.slice(0, 10);

  const summary = (db.legalDocuments || []).find((d) => d.slug === slug);
  if (summary) {
    summary.current_version = target.version;
    summary.effective_date = target.effective_date;
    summary.last_updated_date = target.last_updated_date;
    summary.updated_at = now;
    if (target.requires_reconsent) {
      summary.requires_reconsent_version = target.version;
    }
  }

  appendComplianceAudit(
    'klinik_platform',
    { id: user.id, name: user.name, role: user.role },
    'LEGAL_POLICY_PUBLISHED',
    target.is_material_change ? 'warning' : 'info',
    `Published ${slug} v${target.version} (Material change: ${target.is_material_change}, Re-consent required: ${target.requires_reconsent}).`,
    req.ip || '127.0.0.1'
  );

  if (target.is_material_change || target.requires_reconsent) {
    addComplianceNotification({
      recipient_role: 'customer',
      category: target.requires_reconsent ? 'reconsent_required' : 'policy_update',
      severity: target.requires_reconsent ? 'urgent' : 'warning',
      title: `Policy Updated: ${target.document_title} (v${target.version})`,
      message: `${target.change_summary || 'A material update has been published.'} ${target.requires_reconsent ? 'Please review and confirm re-consent.' : ''}`,
      action_url: `/${slug}`,
      reference_id: target.id,
    });
  }

  storageManager.saveImmediate();
  res.json({ success: true, published: target, summary });
});

complianceRouter.get('/api/compliance/settings', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Forbidden: SuperAdmin clearance required.' });
  }
  const db = getCollections();
  res.json({ success: true, settings: db.complianceSettings });
});

complianceRouter.put('/api/compliance/settings', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Forbidden: Only SuperAdmin can configure entity, DPO, and regulatory placeholders.' });
  }
  const db = getCollections();
  const prev = db.complianceSettings || { ...DEFAULT_COMPLIANCE_SETTINGS };
  const now = new Date().toISOString();

  db.complianceSettings = {
    ...prev,
    registered_legal_entity: req.body.registered_legal_entity ?? prev.registered_legal_entity,
    registered_office_address: req.body.registered_office_address ?? prev.registered_office_address,
    dpo_name_or_title: req.body.dpo_name_or_title ?? prev.dpo_name_or_title,
    dpo_email: req.body.dpo_email ?? prev.dpo_email,
    dpo_phone: req.body.dpo_phone ?? prev.dpo_phone,
    support_email: req.body.support_email ?? prev.support_email,
    support_phone: req.body.support_phone ?? prev.support_phone,
    website_url: req.body.website_url ?? prev.website_url,
    odpc_registration_status: req.body.odpc_registration_status ?? prev.odpc_registration_status,
    odpc_registration_reference: req.body.odpc_registration_reference ?? prev.odpc_registration_reference,
    ppb_regulatory_status: req.body.ppb_regulatory_status ?? prev.ppb_regulatory_status,
    ppb_reference: req.body.ppb_reference ?? prev.ppb_reference,
    updated_by_id: user.id,
    updated_by_name: user.name,
    updated_at: now,
  };

  appendComplianceAudit(
    'klinik_platform',
    { id: user.id, name: user.name, role: user.role },
    'COMPLIANCE_SETTINGS_UPDATED',
    'info',
    `Compliance legal entity & DPO placeholders updated by ${user.name}.`,
    req.ip || '127.0.0.1'
  );

  storageManager.saveImmediate();
  res.json({ success: true, settings: db.complianceSettings });
});

// ==========================================
// 4. PHARMACY COMPLIANCE PROFILE, LICENSING & DOCUMENT UPLOADS
// ==========================================

complianceRouter.get('/api/compliance/pharmacies', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || !['superadmin', 'admin', 'pharmacist', 'pharmTech', 'assistant'].includes(user.role)) {
    return res.status(403).json({ error: 'Forbidden: Pharmacy compliance records are restricted to authorized facility staff and SuperAdmin.' });
  }
  const db = getCollections();

  if (user.role === 'superadmin') {
    const requestedPhId = req.query.pharmacy_id as string | undefined;
    const profiles = requestedPhId
      ? (db.pharmacyComplianceProfiles || []).filter((p) => p.pharmacy_id === requestedPhId)
      : db.pharmacyComplianceProfiles || [];
    const documents = requestedPhId
      ? (db.complianceDocuments || []).filter((d) => d.pharmacy_id === requestedPhId)
      : db.complianceDocuments || [];
    return res.json({ success: true, profiles, documents, pharmacies: db.pharmacies });
  }

  const requestedPhId = req.query.pharmacy_id as string | undefined;
  if (requestedPhId && requestedPhId !== user.pharmacy_id) {
    return res.status(403).json({ error: 'Cross-tenant access denied: You cannot view another pharmacy’s compliance dossier.' });
  }

  const profiles = (db.pharmacyComplianceProfiles || []).filter((p) => p.pharmacy_id === user.pharmacy_id);
  const documents = (db.complianceDocuments || []).filter((d) => d.pharmacy_id === user.pharmacy_id);
  res.json({ success: true, profiles, documents });
});

complianceRouter.put('/api/compliance/pharmacies/:pharmacyId', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || !['superadmin', 'admin', 'pharmacist'].includes(user.role)) {
    return res.status(403).json({ error: 'Forbidden: Only Pharmacy Admin, Reviewing Pharmacist, or SuperAdmin can update pharmacy compliance profiles.' });
  }
  const { pharmacyId } = req.params;
  if (user.role !== 'superadmin' && user.pharmacy_id !== pharmacyId) {
    return res.status(403).json({ error: 'Cross-tenant write forbidden.' });
  }

  const db = getCollections();
  const pharmacy = db.pharmacies.find((p) => p.id === pharmacyId);
  if (!pharmacy) {
    return res.status(404).json({ error: 'Pharmacy tenant not found.' });
  }

  const now = new Date().toISOString();
  let profile = (db.pharmacyComplianceProfiles || []).find((p) => p.pharmacy_id === pharmacyId);

  const {
    legal_entity_name,
    kra_pin,
    ppb_premise_license_no,
    ppb_license_expiry_date,
    superintendent_pharmacist_name,
    superintendent_reg_no,
    superintendent_license_expiry_date,
    physical_address,
    county,
    emergency_contact_phone,
    direct_mpesa_paybill_or_till,
    direct_mpesa_account_owner,
    submit_for_review = true,
  } = req.body;

  if (!legal_entity_name || !ppb_premise_license_no || !superintendent_pharmacist_name || !superintendent_reg_no) {
    return res.status(400).json({ error: 'Legal entity name, PPB premise license number, superintendent pharmacist name and registration number are required.' });
  }

  const nextStatus: PharmacyComplianceStatus =
    submit_for_review ? 'SUBMITTED' : profile?.compliance_status || 'DRAFT';

  if (profile) {
    profile.legal_entity_name = legal_entity_name.trim();
    profile.kra_pin = kra_pin?.trim();
    profile.ppb_premise_license_no = ppb_premise_license_no.trim();
    profile.ppb_license_expiry_date = ppb_license_expiry_date || profile.ppb_license_expiry_date;
    profile.superintendent_pharmacist_name = superintendent_pharmacist_name.trim();
    profile.superintendent_reg_no = superintendent_reg_no.trim();
    profile.superintendent_license_expiry_date = superintendent_license_expiry_date || profile.superintendent_license_expiry_date;
    profile.physical_address = (physical_address || pharmacy.address || '').trim();
    profile.county = county || pharmacy.county;
    profile.emergency_contact_phone = (emergency_contact_phone || pharmacy.phone || '').trim();
    profile.direct_mpesa_paybill_or_till = direct_mpesa_paybill_or_till?.trim();
    profile.direct_mpesa_account_owner = direct_mpesa_account_owner?.trim();
    profile.compliance_status = nextStatus;
    if (submit_for_review) profile.submitted_at = now;
    profile.updated_at = now;
  } else {
    profile = {
      id: `comp-ph-${Date.now()}`,
      pharmacy_id: pharmacyId,
      pharmacy_name: pharmacy.name,
      legal_entity_name: legal_entity_name.trim(),
      kra_pin: kra_pin?.trim(),
      ppb_premise_license_no: ppb_premise_license_no.trim(),
      ppb_license_expiry_date: ppb_license_expiry_date || '2026-12-31',
      superintendent_pharmacist_name: superintendent_pharmacist_name.trim(),
      superintendent_reg_no: superintendent_reg_no.trim(),
      superintendent_license_expiry_date: superintendent_license_expiry_date || '2026-12-31',
      physical_address: (physical_address || pharmacy.address || '').trim(),
      county: county || pharmacy.county,
      emergency_contact_phone: (emergency_contact_phone || pharmacy.phone || '').trim(),
      direct_mpesa_paybill_or_till: direct_mpesa_paybill_or_till?.trim(),
      direct_mpesa_account_owner: direct_mpesa_account_owner?.trim(),
      compliance_status: nextStatus,
      submitted_at: submit_for_review ? now : undefined,
      created_at: now,
      updated_at: now,
    };
    db.pharmacyComplianceProfiles!.unshift(profile);
  }

  // Sync key details to pharmacy entity
  pharmacy.registration_number = profile.ppb_premise_license_no;
  pharmacy.superintendent_name = profile.superintendent_pharmacist_name;
  pharmacy.superintendent_reg_number = profile.superintendent_reg_no;

  appendComplianceAudit(
    pharmacyId,
    { id: user.id, name: user.name, role: user.role },
    'PHARMACY_COMPLIANCE_UPDATED',
    'info',
    `Compliance profile updated for ${pharmacy.name} (PPB Premise: ${profile.ppb_premise_license_no}, Status: ${profile.compliance_status}).`,
    req.ip || '127.0.0.1'
  );

  if (submit_for_review) {
    addComplianceNotification({
      recipient_role: 'superadmin',
      pharmacy_id: pharmacyId,
      category: 'license_expiry',
      severity: 'info',
      title: `Pharmacy Compliance Submitted: ${pharmacy.name}`,
      message: `${pharmacy.name} submitted PPB Premise Licence (${profile.ppb_premise_license_no}) for SuperAdmin verification.`,
      reference_id: profile.id,
    });
  }

  storageManager.saveImmediate();
  res.json({ success: true, profile });
});

complianceRouter.post('/api/compliance/pharmacies/:pharmacyId/documents', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || !['superadmin', 'admin', 'pharmacist'].includes(user.role)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  const { pharmacyId } = req.params;
  if (user.role !== 'superadmin' && user.pharmacy_id !== pharmacyId) {
    return res.status(403).json({ error: 'Cross-tenant upload forbidden.' });
  }

  const { doc_type = 'ppb_premise_license', doc_label, file_name, file_url, mime_type = 'application/pdf', size_bytes = 1024 } = req.body;
  if (!file_name || !file_url) {
    return res.status(400).json({ error: 'Document file_name and file_url are required.' });
  }

  const securityCheck = validateFileUploadPayload({
    fileName: file_name,
    mimeType: mime_type,
    sizeBytes: Number(size_bytes) || 1024,
  });
  if (!securityCheck.valid) {
    return res.status(400).json({ error: securityCheck.error });
  }

  const db = getCollections();
  const docRecord: ComplianceSupportingDocument = {
    id: `cdoc-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    pharmacy_id: pharmacyId,
    doc_type,
    doc_label: doc_label || doc_type.replace(/_/g, ' '),
    file_name,
    file_url,
    mime_type,
    size_bytes: Number(size_bytes) || 1024,
    uploaded_by_id: user.id,
    uploaded_by_name: user.name,
    uploaded_at: new Date().toISOString(),
    verification_status: 'pending',
  };
  db.complianceDocuments!.unshift(docRecord);
  storageManager.saveImmediate();
  res.status(201).json({ success: true, document: docRecord });
});

complianceRouter.get('/api/compliance/documents/:docId/download', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required for private compliance documents.' });
  }
  const db = getCollections();
  const doc = (db.complianceDocuments || []).find((d) => d.id === req.params.docId);
  if (!doc) {
    return res.status(404).json({ error: 'Document not found.' });
  }
  if (user.role !== 'superadmin' && user.pharmacy_id !== doc.pharmacy_id) {
    return res.status(403).json({ error: 'Forbidden: Cross-tenant compliance document access blocked.' });
  }
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ success: true, document: doc });
});

complianceRouter.post('/api/compliance/pharmacies/:pharmacyId/verify', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Forbidden: Only Klinik SuperAdmin can verify, reject, or suspend pharmacy compliance profiles.' });
  }
  const { pharmacyId } = req.params;
  const { status, review_notes = '' } = req.body as { status: PharmacyComplianceStatus; review_notes?: string };
  const allowed: PharmacyComplianceStatus[] = ['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'EXPIRED', 'SUSPENDED'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: 'Invalid pharmacy compliance verification status.' });
  }

  const db = getCollections();
  const pharmacy = db.pharmacies.find((p) => p.id === pharmacyId);
  const profile = (db.pharmacyComplianceProfiles || []).find((p) => p.pharmacy_id === pharmacyId);
  if (!pharmacy) {
    return res.status(404).json({ error: 'Pharmacy not found.' });
  }
  if (!profile) {
    return res.status(404).json({ error: 'Pharmacy compliance profile has not been created yet.' });
  }

  const now = new Date().toISOString();
  profile.compliance_status = status;
  profile.review_notes = review_notes;
  profile.verified_by_id = user.id;
  profile.verified_by_name = user.name;
  profile.verified_at = now;
  profile.updated_at = now;

  // Update supporting docs verification state if verified/rejected
  (db.complianceDocuments || []).forEach((d) => {
    if (d.pharmacy_id === pharmacyId) {
      if (status === 'VERIFIED') d.verification_status = 'verified';
      if (status === 'REJECTED') d.verification_status = 'rejected';
    }
  });

  // Compliance gate effect on pharmacy activity
  if (status === 'SUSPENDED' || status === 'REJECTED' || status === 'EXPIRED') {
    pharmacy.status = 'suspended';
  } else if (status === 'VERIFIED' && pharmacy.approval_status !== 'pending_approval') {
    pharmacy.status = 'active';
  }

  appendComplianceAudit(
    pharmacyId,
    { id: user.id, name: user.name, role: user.role },
    status === 'SUSPENDED' || status === 'REJECTED' ? 'PHARMACY_COMPLIANCE_SUSPENDED' : 'PHARMACY_COMPLIANCE_VERIFIED',
    status === 'SUSPENDED' ? 'high' : 'info',
    `SuperAdmin ${user.name} set ${pharmacy.name} compliance status to ${status}. Notes: ${review_notes || 'None'}`,
    req.ip || '127.0.0.1'
  );

  addComplianceNotification({
    recipient_role: 'pharmacy',
    pharmacy_id: pharmacyId,
    category: 'license_expiry',
    severity: status === 'VERIFIED' ? 'info' : 'urgent',
    title: `Compliance Verification Update: ${status}`,
    message: `Klinik Compliance set ${pharmacy.name} status to ${status}. ${review_notes || ''}`,
    reference_id: profile.id,
  });

  storageManager.saveImmediate();
  res.json({ success: true, profile, pharmacy_status: pharmacy.status });
});

// ==========================================
// 5. CUSTOMER RETURN, CANCELLATION, MEDICINE QUALITY & QUARANTINE
// ==========================================

complianceRouter.post('/api/returns', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required to submit a return, cancellation, or complaint.' });
  }
  const db = getCollections();
  const {
    order_id,
    order_type = 'otc',
    category,
    description,
    affected_items = [],
    evidence_urls = [],
    evidence_names = [],
    requested_resolution = 'refund',
    requested_refund_kes,
  } = req.body;

  if (!order_id || !category || !description || !description.trim()) {
    return res.status(400).json({ error: 'order_id, category, and description are required.' });
  }

  // Locate order (OTC CustomerOrder or PrescriptionTicket)
  const otcOrder = (db.customerOrders || []).find((o) => o.id === order_id || o.order_number === order_id);
  const rxTicket = (db.prescriptionTickets || []).find((t) => t.id === order_id || t.ticket_number === order_id);
  const target = otcOrder || rxTicket;

  if (!target) {
    return res.status(404).json({ error: 'Referenced order or prescription ticket not found.' });
  }

  const requesterCustomerId = user.associated_patient_id || user.id;
  if (user.role === 'patient' && target.customer_id !== requesterCustomerId && target.customer_id !== user.id) {
    return res.status(403).json({ error: 'Forbidden: You may only submit return or quality complaints for your own orders.' });
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const orderTime = new Date(target.updated_at || target.created_at).getTime();
  const hoursSince = Math.max(0, (now.getTime() - orderTime) / (1000 * 60 * 60));
  const within48h = hoursSince <= 48;

  const isQualityIncident = QUALITY_INCIDENT_CATEGORIES.includes(category as ReturnRequestCategory);
  const pharmacy = db.pharmacies.find((p) => p.id === target.pharmacy_id);
  const pharmacyName = (target as any).pharmacy_name || pharmacy?.name || 'Participating Pharmacy';

  // Determine initial workflow state
  let initialStatus: ReturnRequestStatus = 'SUBMITTED';
  const orderStatusLower = String((target as any).status || '').toLowerCase();

  if (
    category === 'cancellation_request' &&
    ['awaiting_payment', 'new', 'new – awaiting pharmacy response', 'viewed', 'quotation in progress'].includes(orderStatusLower)
  ) {
    initialStatus = 'CANCELLED_BEFORE_ACCEPTANCE';
    (target as any).status = otcOrder ? 'cancelled' : 'CANCELLED';
    (target as any).updated_at = nowIso;
  } else if (isQualityIncident) {
    initialStatus = 'QUARANTINED';
  }

  const returnId = `RET-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const quarantinedIds: string[] = [];

  // Lock matching stock batches in Quarantine for medicine quality/safety incidents so they cannot be resold
  if (isQualityIncident) {
    const affectedList: Array<{ inventory_id?: string; item_id?: string; item_name?: string; batch_number?: string }> =
      Array.isArray(affected_items) && affected_items.length > 0
        ? affected_items
        : otcOrder?.items || [];

    for (const aff of affectedList) {
      const exactMatches = db.inventory.filter(
        (inv) =>
          inv.pharmacy_id === target.pharmacy_id &&
          ((aff.inventory_id && inv.id === aff.inventory_id) ||
            (aff.item_id && inv.id === aff.item_id))
      );
      const fallbackMatches =
        exactMatches.length > 0
          ? exactMatches
          : db.inventory.filter(
              (inv) =>
                inv.pharmacy_id === target.pharmacy_id &&
                ((aff.batch_number && inv.batch_number === aff.batch_number) ||
                  (aff.item_name && inv.brand_name.toLowerCase() === aff.item_name.toLowerCase()))
            );
      for (const matchedInv of fallbackMatches) {
        matchedInv.status = 'quarantined';
        matchedInv.quarantine_reason = `Quarantined due to customer ${category.replace(/_/g, ' ')} report (${returnId})`;
        matchedInv.quarantined_at = nowIso;
        matchedInv.quarantined_by = `System Quarantine Trigger (${user.name})`;
        matchedInv.quarantine_return_id = returnId;
        if (!quarantinedIds.includes(matchedInv.id)) {
          quarantinedIds.push(matchedInv.id);
        }
      }
    }
  }

  const returnReq: ReturnRequest = {
    id: returnId,
    return_code: returnId,
    order_id: target.id,
    order_type: rxTicket ? 'prescription_ticket' : order_type,
    customer_id: target.customer_id,
    customer_name: (target as any).customer_name || user.name,
    customer_phone: (target as any).customer_phone || user.phone,
    pharmacy_id: target.pharmacy_id,
    pharmacy_name: pharmacyName,
    category,
    description: description.trim(),
    affected_items: Array.isArray(affected_items) ? affected_items : [],
    evidence_urls: Array.isArray(evidence_urls) ? evidence_urls : [],
    evidence_names: Array.isArray(evidence_names) ? evidence_names : [],
    is_medicine_quality_incident: isQualityIncident,
    quarantined_inventory_ids: quarantinedIds,
    within_48_hours: within48h,
    statutory_rights_note:
      '48-hour operational reporting guide checked; mandatory statutory consumer rights for incorrect, defective, expired, tampered, or unsafe goods remain preserved.',
    status: initialStatus,
    requested_resolution,
    requested_refund_kes:
      requested_refund_kes !== undefined
        ? Number(requested_refund_kes)
        : (otcOrder?.total_amount ?? otcOrder?.total_kes ?? rxTicket?.quotation?.grand_total_kes ?? 0),
    thread: [
      {
        id: `rthread-${Date.now()}`,
        sender_role: 'customer',
        sender_id: user.id,
        sender_name: user.name,
        message: description.trim(),
        timestamp: nowIso,
      },
    ],
    created_at: nowIso,
    updated_at: nowIso,
  };

  db.returnRequests!.unshift(returnReq);

  appendComplianceAudit(
    target.pharmacy_id,
    { id: user.id, name: user.name, role: user.role },
    isQualityIncident ? 'MEDICINE_BATCH_QUARANTINED' : 'RETURN_REQUEST_SUBMITTED',
    isQualityIncident ? 'high' : 'info',
    `${returnId} submitted for order ${target.id} (${category}). Quarantine locked ${quarantinedIds.length} inventory batch(es).`,
    req.ip || '127.0.0.1'
  );

  addComplianceNotification({
    recipient_role: 'pharmacy',
    pharmacy_id: target.pharmacy_id,
    category: isQualityIncident ? 'medicine_quarantine' : 'return_complaint',
    severity: isQualityIncident ? 'urgent' : 'warning',
    title: isQualityIncident
      ? `URGENT Medicine Quality / Quarantine Alert: ${returnId}`
      : `New Return / Cancellation Request: ${returnId}`,
    message: `Customer submitted ${category.replace(/_/g, ' ')} on ${target.id}. ${quarantinedIds.length > 0 ? `${quarantinedIds.length} batch(es) locked in quarantine.` : ''}`,
    reference_id: returnId,
  });

  if (isQualityIncident) {
    addComplianceNotification({
      recipient_role: 'superadmin',
      pharmacy_id: target.pharmacy_id,
      category: 'medicine_quarantine',
      severity: 'urgent',
      title: `Platform Medicine Quality Incident: ${returnId}`,
      message: `${pharmacyName} order ${target.id} flagged for ${category.replace(/_/g, ' ')}.`,
      reference_id: returnId,
    });
  }

  storageManager.saveImmediate();
  res.status(201).json({ success: true, returnRequest: returnReq });
});

complianceRouter.get('/api/returns/my', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = getCollections();
  const custId = user.associated_patient_id || user.id;
  const list = (db.returnRequests || []).filter((r) => r.customer_id === custId || r.customer_id === user.id);
  res.json({ success: true, returns: list });
});

complianceRouter.get('/api/pharmacy/returns', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || !['admin', 'pharmacist', 'pharmTech', 'superadmin'].includes(user.role)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  const db = getCollections();
  const pharmacyId = user.role === 'superadmin' ? (req.query.pharmacy_id as string) : user.pharmacy_id;
  const list = pharmacyId
    ? (db.returnRequests || []).filter((r) => r.pharmacy_id === pharmacyId)
    : db.returnRequests || [];
  res.json({ success: true, returns: list });
});

complianceRouter.get('/api/compliance/returns', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Forbidden: Only SuperAdmin can access the cross-platform Return & Complaint Register.' });
  }
  const db = getCollections();
  res.json({ success: true, returns: db.returnRequests || [] });
});

complianceRouter.post('/api/returns/:id/reply', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = getCollections();
  const rr = (db.returnRequests || []).find((r) => r.id === req.params.id);
  if (!rr) return res.status(404).json({ error: 'Return request not found.' });

  const custId = user.associated_patient_id || user.id;
  if (user.role === 'patient' && rr.customer_id !== custId && rr.customer_id !== user.id) {
    return res.status(403).json({ error: 'Forbidden: Not your return request.' });
  }
  if (['admin', 'pharmacist', 'pharmTech'].includes(user.role) && rr.pharmacy_id !== user.pharmacy_id) {
    return res.status(403).json({ error: 'Forbidden: Cross-pharmacy access blocked.' });
  }

  const { message } = req.body;
  if (!message || !message.trim()) {
    return res.status(400).json({ error: 'Reply message is required.' });
  }
  const now = new Date().toISOString();
  rr.thread.push({
    id: `rthread-${Date.now()}`,
    sender_role: user.role === 'patient' ? 'customer' : user.role === 'superadmin' ? 'superadmin' : 'pharmacy',
    sender_id: user.id,
    sender_name: user.name,
    message: message.trim(),
    timestamp: now,
  });
  rr.updated_at = now;
  storageManager.saveImmediate();
  res.json({ success: true, returnRequest: rr });
});

complianceRouter.post('/api/returns/:id/pharmacy-action', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || !['admin', 'pharmacist', 'superadmin'].includes(user.role)) {
    return res.status(403).json({ error: 'Forbidden: Pharmacy Admin, Reviewing Pharmacist, or SuperAdmin required.' });
  }
  const db = getCollections();
  const rr = (db.returnRequests || []).find((r) => r.id === req.params.id);
  if (!rr) return res.status(404).json({ error: 'Return request not found.' });

  if (user.role !== 'superadmin' && rr.pharmacy_id !== user.pharmacy_id) {
    return res.status(403).json({ error: 'Cross-tenant mutation forbidden.' });
  }

  const { status, pharmacy_response = '', rejection_reason = '', inventory_ids_to_quarantine = [] } = req.body;
  if (status === 'REJECTED' && !rejection_reason.trim()) {
    return res.status(400).json({ error: 'A clear rejection reason is required when rejecting a customer return request.' });
  }

  const now = new Date().toISOString();
  rr.status = status;
  rr.pharmacy_response = pharmacy_response || rr.pharmacy_response;
  if (rejection_reason) rr.rejection_reason = rejection_reason.trim();
  if (status === 'RESOLVED' || status === 'CLOSED') {
    rr.resolved_at = now;
    rr.resolution_notes = pharmacy_response || 'Resolved by reviewing team.';
  }

  if (status === 'QUARANTINED' && Array.isArray(inventory_ids_to_quarantine)) {
    for (const invId of inventory_ids_to_quarantine) {
      const inv = db.inventory.find((i) => i.id === invId && i.pharmacy_id === rr.pharmacy_id);
      if (inv) {
        inv.status = 'quarantined';
        inv.quarantine_reason = `Quarantined via return investigation ${rr.id}`;
        inv.quarantined_at = now;
        inv.quarantined_by = user.name;
        inv.quarantine_return_id = rr.id;
        if (!rr.quarantined_inventory_ids) rr.quarantined_inventory_ids = [];
        if (!rr.quarantined_inventory_ids.includes(inv.id)) rr.quarantined_inventory_ids.push(inv.id);
      }
    }
  }

  if (pharmacy_response) {
    rr.thread.push({
      id: `rthread-${Date.now()}`,
      sender_role: user.role === 'superadmin' ? 'superadmin' : 'pharmacy',
      sender_id: user.id,
      sender_name: user.name,
      message: pharmacy_response,
      timestamp: now,
    });
  }
  rr.updated_at = now;

  appendComplianceAudit(
    rr.pharmacy_id,
    { id: user.id, name: user.name, role: user.role },
    'RETURN_REQUEST_UPDATED',
    status === 'QUARANTINED' ? 'high' : 'info',
    `Return ${rr.id} updated to ${status} by ${user.name}.`,
    req.ip || '127.0.0.1'
  );

  addComplianceNotification({
    recipient_role: 'customer',
    recipient_user_id: rr.customer_id,
    category: 'return_complaint',
    severity: status === 'REJECTED' ? 'warning' : 'info',
    title: `Return Update (${rr.return_code}): ${status.replace(/_/g, ' ')}`,
    message: pharmacy_response || rejection_reason || `Status updated to ${status}.`,
    reference_id: rr.id,
  });

  storageManager.saveImmediate();
  res.json({ success: true, returnRequest: rr });
});

complianceRouter.post('/api/returns/:id/escalate', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = getCollections();
  const rr = (db.returnRequests || []).find((r) => r.id === req.params.id);
  if (!rr) return res.status(404).json({ error: 'Return request not found.' });

  const custId = user.associated_patient_id || user.id;
  if (user.role === 'patient' && rr.customer_id !== custId && rr.customer_id !== user.id) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const { escalation_reason = 'Customer escalated unresolved return/complaint for Klinik Compliance Review' } = req.body;
  const now = new Date().toISOString();
  rr.status = 'ESCALATED_TO_KLINIK';
  rr.escalation_reason = escalation_reason;
  rr.updated_at = now;
  rr.thread.push({
    id: `rthread-${Date.now()}`,
    sender_role: user.role === 'patient' ? 'customer' : 'superadmin',
    sender_id: user.id,
    sender_name: user.name,
    message: `[ESCALATED TO KLINIK COMPLIANCE]: ${escalation_reason}`,
    timestamp: now,
  });

  addComplianceNotification({
    recipient_role: 'superadmin',
    pharmacy_id: rr.pharmacy_id,
    category: 'return_complaint',
    severity: 'urgent',
    title: `Return Escalated to Klinik: ${rr.return_code}`,
    message: escalation_reason,
    reference_id: rr.id,
  });

  storageManager.saveImmediate();
  res.json({ success: true, returnRequest: rr });
});

complianceRouter.post('/api/inventory/:id/unquarantine', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || !['admin', 'pharmacist', 'superadmin'].includes(user.role)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  const db = getCollections();
  const item = db.inventory.find((i) => i.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Inventory item not found.' });
  if (user.role !== 'superadmin' && item.pharmacy_id !== user.pharmacy_id) {
    return res.status(403).json({ error: 'Cross-tenant action forbidden.' });
  }
  item.status = item.current_stock <= item.reorder_level ? 'low_stock' : 'in_stock';
  item.quarantine_reason = undefined;
  item.quarantined_at = undefined;
  item.quarantined_by = undefined;
  appendComplianceAudit(
    item.pharmacy_id,
    { id: user.id, name: user.name, role: user.role },
    'MEDICINE_BATCH_RELEASED',
    'warning',
    `Released batch ${item.batch_number} (${item.brand_name}) from Quarantine. Reason: ${req.body.reason || 'Inspection cleared'}`,
    req.ip || '127.0.0.1'
  );
  storageManager.saveImmediate();
  res.json({ success: true, item });
});

// ==========================================
// 6. DUAL-PAYMENT REFUND PROCESSING (Idempotent & Audited)
// ==========================================

complianceRouter.get('/api/compliance/refunds', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = getCollections();
  let list = [...(db.refundTransactions || [])];
  if (user.role === 'superadmin') {
    // full platform view
  } else if (['admin', 'pharmacist'].includes(user.role)) {
    list = list.filter((r) => r.pharmacy_id === user.pharmacy_id);
  } else if (user.role === 'patient') {
    const custId = user.associated_patient_id || user.id;
    list = list.filter((r) => r.customer_id === custId || r.customer_id === user.id);
  } else {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  res.json({ success: true, refunds: list });
});

complianceRouter.post('/api/refunds/:returnId/initiate', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || !['admin', 'pharmacist', 'superadmin'].includes(user.role)) {
    return res.status(403).json({ error: 'Forbidden: Only Pharmacy Admin, Pharmacist, or SuperAdmin may initiate refunds.' });
  }
  const db = getCollections();
  const rr = (db.returnRequests || []).find((r) => r.id === req.params.returnId);
  if (!rr) return res.status(404).json({ error: 'Return request not found.' });
  if (user.role !== 'superadmin' && rr.pharmacy_id !== user.pharmacy_id) {
    return res.status(403).json({ error: 'Cross-tenant refund initiation forbidden.' });
  }

  const {
    payment_recipient_type = 'klinik_sasapay',
    payment_channel = 'klinik_sasapay_stk',
    original_tx_ref = '',
    refund_amount_kes,
    refund_channel = payment_recipient_type === 'pharmacy_direct' ? 'direct_pharmacy_reversal' : 'original_mpesa',
    idempotency_key,
    notes = '',
  } = req.body as {
    payment_recipient_type?: PaymentRecipientType;
    payment_channel?: RefundTransaction['payment_channel'];
    original_tx_ref?: string;
    refund_amount_kes?: number;
    refund_channel?: RefundTransaction['refund_channel'];
    idempotency_key?: string;
    notes?: string;
  };

  const amount = Number(refund_amount_kes ?? rr.requested_refund_kes ?? 0);
  if (isNaN(amount) || amount <= 0) {
    return res.status(400).json({ error: 'A valid positive refund amount in KES is required.' });
  }

  const effIdempotencyKey = idempotency_key?.trim() || `IDEMP-${rr.id}-${amount}`;
  const duplicateKey = (db.refundTransactions || []).find((rf) => rf.idempotency_key === effIdempotencyKey);
  if (duplicateKey) {
    return res.status(409).json({
      error: 'Duplicate refund prevention: A refund with this idempotency key already exists.',
      existing_refund: duplicateKey,
    });
  }

  const existingActive = (db.refundTransactions || []).find(
    (rf) => rf.return_request_id === rr.id && !['FAILED', 'REJECTED'].includes(rf.status)
  );
  if (existingActive) {
    return res.status(409).json({
      error: 'An active or completed refund already exists for this return request.',
      existing_refund: existingActive,
    });
  }

  // Dual-Payment Safeguard: Klinik gateway cannot directly execute payouts for money paid straight to Pharmacy Paybill/Till
  const isDirectPharmacy = payment_recipient_type === 'pharmacy_direct';
  const now = new Date().toISOString();

  const refundTx: RefundTransaction = {
    id: `RFD-${now.slice(0, 4)}-${Math.floor(1000 + Math.random() * 9000)}`,
    idempotency_key: effIdempotencyKey,
    return_request_id: rr.id,
    order_id: rr.order_id,
    customer_id: rr.customer_id,
    customer_name: rr.customer_name,
    pharmacy_id: rr.pharmacy_id,
    pharmacy_name: rr.pharmacy_name,
    payment_recipient_type,
    payment_channel: isDirectPharmacy && !payment_channel ? 'mpesa_paybill_direct' : payment_channel,
    original_tx_ref,
    refund_amount_kes: amount,
    refund_channel: isDirectPharmacy ? 'direct_pharmacy_reversal' : refund_channel,
    // CRITICAL: Approval/Initiation NEVER marks status COMPLETED automatically!
    status: isDirectPharmacy ? 'DIRECT_PHARMACY_INSTRUCTED' : 'INITIATED',
    approved_by_id: user.id,
    approved_by_name: user.name,
    approved_at: now,
    initiated_by_id: user.id,
    initiated_by_name: user.name,
    initiated_at: now,
    notes:
      notes ||
      (isDirectPharmacy
        ? 'Direct Pharmacy M-Pesa/Till settlement: Receiving pharmacy must execute and record reversal reference.'
        : 'Klinik/SasaPay intermediary refund initiated. Awaiting confirmed payout reference.'),
    created_at: now,
    updated_at: now,
  };

  db.refundTransactions!.unshift(refundTx);
  rr.status = 'APPROVED_FOR_REFUND';
  rr.updated_at = now;

  appendComplianceAudit(
    rr.pharmacy_id,
    { id: user.id, name: user.name, role: user.role },
    'REFUND_INITIATED',
    'info',
    `Refund ${refundTx.id} (${refundTx.status}) created for ${rr.id} — KES ${amount.toLocaleString()} via ${payment_recipient_type}.`,
    req.ip || '127.0.0.1'
  );

  addComplianceNotification({
    recipient_role: 'customer',
    recipient_user_id: rr.customer_id,
    category: 'refund_status',
    severity: 'info',
    title: `Refund ${isDirectPharmacy ? 'Instructed to Pharmacy' : 'Initiated'}: ${refundTx.id}`,
    message: `Refund of KES ${amount.toLocaleString()} for ${rr.return_code} has been ${isDirectPharmacy ? 'assigned to the receiving pharmacy for direct M-Pesa reversal' : 'initiated via Klinik payment channel'}.`,
    reference_id: refundTx.id,
  });

  storageManager.saveImmediate();
  res.status(201).json({ success: true, refund: refundTx });
});

complianceRouter.post('/api/refunds/:refundId/confirm-payment', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || !['admin', 'superadmin'].includes(user.role)) {
    return res.status(403).json({ error: 'Forbidden: Only Pharmacy Admin or SuperAdmin can confirm final refund payout.' });
  }
  const db = getCollections();
  const refundTx = (db.refundTransactions || []).find((r) => r.id === req.params.refundId);
  if (!refundTx) return res.status(404).json({ error: 'Refund transaction not found.' });

  if (refundTx.payment_recipient_type === 'pharmacy_direct') {
    if (user.role !== 'superadmin' && user.pharmacy_id !== refundTx.pharmacy_id) {
      return res.status(403).json({ error: 'Cross-tenant confirmation forbidden.' });
    }
  } else {
    // Klinik/SasaPay funds must only be marked COMPLETED by Klinik SuperAdmin treasury reconciliation
    if (user.role !== 'superadmin') {
      return res.status(403).json({
        error: 'Forbidden: Klinik SasaPay / gateway refunds can only be confirmed completed by Klinik SuperAdmin treasury verification.',
      });
    }
  }

  const { refund_tx_ref, notes = '' } = req.body;
  if (!refund_tx_ref || !String(refund_tx_ref).trim()) {
    return res.status(400).json({ error: 'Verified payout transaction reference (refund_tx_ref) is mandatory before marking COMPLETED.' });
  }

  const now = new Date().toISOString();
  refundTx.status = 'COMPLETED';
  refundTx.refund_tx_ref = String(refund_tx_ref).trim();
  refundTx.completed_at = now;
  refundTx.updated_at = now;
  if (notes) refundTx.notes = `${refundTx.notes || ''} | Confirmed: ${notes}`;

  const rr = (db.returnRequests || []).find((r) => r.id === refundTx.return_request_id);
  if (rr) {
    rr.status = 'RESOLVED';
    rr.resolved_at = now;
    rr.updated_at = now;
  }

  appendComplianceAudit(
    refundTx.pharmacy_id,
    { id: user.id, name: user.name, role: user.role },
    'REFUND_COMPLETED',
    'info',
    `Refund ${refundTx.id} COMPLETED with verified reference ${refundTx.refund_tx_ref} (KES ${refundTx.refund_amount_kes}).`,
    req.ip || '127.0.0.1'
  );

  addComplianceNotification({
    recipient_role: 'customer',
    recipient_user_id: refundTx.customer_id,
    category: 'refund_status',
    severity: 'info',
    title: `Refund Completed: KES ${refundTx.refund_amount_kes.toLocaleString()}`,
    message: `Your refund (${refundTx.id}) is completed. Payout Ref: ${refundTx.refund_tx_ref}.`,
    reference_id: refundTx.id,
  });

  storageManager.saveImmediate();
  res.json({ success: true, refund: refundTx });
});

complianceRouter.post('/api/refunds/:refundId/mark-failed', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || !['admin', 'superadmin'].includes(user.role)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  const db = getCollections();
  const refundTx = (db.refundTransactions || []).find((r) => r.id === req.params.refundId);
  if (!refundTx) return res.status(404).json({ error: 'Refund transaction not found.' });
  if (user.role !== 'superadmin' && refundTx.pharmacy_id !== user.pharmacy_id) {
    return res.status(403).json({ error: 'Cross-tenant action forbidden.' });
  }
  const now = new Date().toISOString();
  refundTx.status = 'FAILED';
  refundTx.failure_reason = req.body.failure_reason || 'Payout failed — retry required';
  refundTx.updated_at = now;
  storageManager.saveImmediate();
  res.json({ success: true, refund: refundTx });
});

// ==========================================
// 7. COURIER DELIVERY LIABILITY & INCIDENTS (Zero Clinical Access)
// ==========================================

complianceRouter.post('/api/courier/incidents', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = getCollections();

  const {
    delivery_task_id,
    order_id,
    order_code,
    incident_type,
    description,
    evidence_url,
    evidence_name,
    evidence_mime_type = 'image/jpeg',
  } = req.body;

  if (!incident_type || !DELIVERY_INCIDENT_TYPES.includes(incident_type)) {
    return res.status(400).json({ error: `Valid delivery incident_type is required: ${DELIVERY_INCIDENT_TYPES.join(', ')}` });
  }
  if (!description || !description.trim()) {
    return res.status(400).json({ error: 'Incident description is required.' });
  }

  if (evidence_url && evidence_name) {
    const check = validateFileUploadPayload({
      fileName: evidence_name,
      mimeType: evidence_mime_type,
      sizeBytes: Math.ceil(String(evidence_url).length * 0.75),
    });
    if (!check.valid) return res.status(400).json({ error: check.error });
  }

  const task =
    db.deliveryTasks.find((t) => t.id === delivery_task_id || t.task_code === order_code) ||
    db.deliveryTasks.find((t) => order_id && (t.order_id === order_id || t.prescription_id === order_id));

  const pharmacyId = task?.pharmacy_id || req.body.pharmacy_id || user.pharmacy_id || 'klinik_platform';
  const pharmacy = db.pharmacies.find((p) => p.id === pharmacyId);
  const now = new Date().toISOString();

  const reportedRole: DeliveryIncident['reported_by_role'] =
    user.role === 'courier'
      ? 'courier'
      : user.role === 'patient'
      ? 'customer'
      : user.role === 'superadmin'
      ? 'superadmin'
      : 'pharmacy';

  const incident: DeliveryIncident = {
    id: `inc-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    incident_code: `INC-${now.slice(0, 4)}-${Math.floor(1000 + Math.random() * 9000)}`,
    delivery_task_id: task?.id || delivery_task_id || 'UNLINKED',
    order_id: task?.order_id || task?.prescription_id || order_id,
    order_code: task?.task_code || order_code || order_id || 'N/A',
    courier_id: task?.courier_id || (user.role === 'courier' ? user.employee_id || user.id : undefined),
    courier_name: task?.assigned_courier_name || (user.role === 'courier' ? user.name : undefined),
    pharmacy_id: pharmacyId,
    pharmacy_name: pharmacy?.name || 'Participating Pharmacy',
    customer_id: task?.customer_id || task?.patient_id,
    customer_name: task?.recipient_name || task?.patient_name,
    incident_type,
    reported_by_role: reportedRole,
    reported_by_id: user.id,
    reported_by_name: user.name,
    description: description.trim(),
    evidence_url,
    evidence_name,
    status: 'OPEN',
    created_at: now,
    updated_at: now,
  };

  db.deliveryIncidents!.unshift(incident);

  appendComplianceAudit(
    pharmacyId,
    { id: user.id, name: user.name, role: user.role },
    'DELIVERY_INCIDENT_REPORTED',
    'warning',
    `Delivery incident ${incident.incident_code} (${incident_type}) reported on ${incident.order_code} by ${user.name}.`,
    req.ip || '127.0.0.1'
  );

  addComplianceNotification({
    recipient_role: 'pharmacy',
    pharmacy_id: pharmacyId,
    category: 'delivery_incident',
    severity: 'urgent',
    title: `Delivery Incident Reported: ${incident.incident_code}`,
    message: `${incident_type.replace(/_/g, ' ')} on ${incident.order_code} (${user.name}).`,
    reference_id: incident.id,
  });

  addComplianceNotification({
    recipient_role: 'superadmin',
    pharmacy_id: pharmacyId,
    category: 'delivery_incident',
    severity: 'warning',
    title: `Delivery Liability Incident: ${incident.incident_code}`,
    message: `${incident_type.replace(/_/g, ' ')} on ${incident.order_code}.`,
    reference_id: incident.id,
  });

  storageManager.saveImmediate();
  // Privacy check: strictly no prescription images, diagnoses, or clinical history returned
  res.status(201).json({ success: true, incident });
});

complianceRouter.get('/api/compliance/delivery-incidents', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = getCollections();

  let list = [...(db.deliveryIncidents || [])];
  if (user.role === 'superadmin') {
    // Full oversight
  } else if (user.role === 'courier') {
    const matchedProfile = (db.courierProfiles || []).find(
      (c) => c.user_id === user.id || c.email === user.email || c.id === user.employee_id
    );
    const courierIds = [user.id, user.employee_id, matchedProfile?.id].filter(Boolean);
    list = list.filter((inc) => inc.reported_by_id === user.id || (inc.courier_id && courierIds.includes(inc.courier_id)));
  } else if (user.role === 'patient') {
    const custId = user.associated_patient_id || user.id;
    list = list.filter((inc) => inc.customer_id === custId || inc.customer_id === user.id || inc.reported_by_id === user.id);
  } else {
    list = list.filter((inc) => inc.pharmacy_id === user.pharmacy_id);
  }

  // Strip any accidental clinical/prescription fields
  const sanitized = list.map((inc) => ({
    ...inc,
    prescription_details: undefined,
    clinical_notes: undefined,
    diagnosis: undefined,
  }));
  res.json({ success: true, incidents: sanitized });
});

complianceRouter.put('/api/compliance/delivery-incidents/:id', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || !['superadmin', 'admin'].includes(user.role)) {
    return res.status(403).json({ error: 'Forbidden: Only SuperAdmin or Pharmacy Admin can resolve delivery incidents.' });
  }
  const db = getCollections();
  const inc = (db.deliveryIncidents || []).find((i) => i.id === req.params.id);
  if (!inc) return res.status(404).json({ error: 'Delivery incident not found.' });
  if (user.role !== 'superadmin' && inc.pharmacy_id !== user.pharmacy_id) {
    return res.status(403).json({ error: 'Cross-tenant access forbidden.' });
  }

  const now = new Date().toISOString();
  if (req.body.status) inc.status = req.body.status;
  if (req.body.responsible_party) inc.responsible_party = req.body.responsible_party;
  if (req.body.investigation_outcome !== undefined) inc.investigation_outcome = req.body.investigation_outcome;
  if (req.body.resolution !== undefined) inc.resolution = req.body.resolution;
  if (inc.status === 'RESOLVED' || inc.status === 'CLOSED') {
    inc.resolved_by_id = user.id;
    inc.resolved_by_name = user.name;
    inc.resolved_at = now;
  }
  inc.updated_at = now;

  appendComplianceAudit(
    inc.pharmacy_id,
    { id: user.id, name: user.name, role: user.role },
    'DELIVERY_INCIDENT_RESOLVED',
    'info',
    `Delivery incident ${inc.incident_code} updated to ${inc.status} (Responsible party: ${inc.responsible_party || 'undetermined'}).`,
    req.ip || '127.0.0.1'
  );

  storageManager.saveImmediate();
  res.json({ success: true, incident: inc });
});

// ==========================================
// 8. DATA PROTECTION & PRIVACY DSR REQUESTS
// ==========================================

complianceRouter.post('/api/privacy-requests', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required to submit a Data Protection request.' });

  const { request_type, details } = req.body;
  if (!request_type || !PRIVACY_REQUEST_TYPES.includes(request_type)) {
    return res.status(400).json({ error: `Valid request_type is required: ${PRIVACY_REQUEST_TYPES.join(', ')}` });
  }
  if (!details || !details.trim()) {
    return res.status(400).json({ error: 'Please explain your privacy or data protection request clearly.' });
  }

  const db = getCollections();
  const now = new Date();
  const due = new Date(now.getTime() + 30 * 86400000);

  const pr: PrivacyRequest = {
    id: `dsr-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    request_code: `DSR-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    user_id: user.id,
    customer_id: user.associated_patient_id,
    requester_name: user.name,
    requester_email: user.email,
    requester_phone: user.phone,
    request_type,
    details: details.trim(),
    identity_verified: false,
    status: 'SUBMITTED',
    due_date: due.toISOString().slice(0, 10),
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
  };

  db.privacyRequests!.unshift(pr);

  appendComplianceAudit(
    'klinik_platform',
    { id: user.id, name: user.name, role: user.role },
    'PRIVACY_REQUEST_SUBMITTED',
    'info',
    `Privacy DSR ${pr.request_code} (${request_type}) submitted by ${user.name}. Statutory 30-day due date: ${pr.due_date}.`,
    req.ip || '127.0.0.1'
  );

  addComplianceNotification({
    recipient_role: 'superadmin',
    category: 'privacy_request',
    severity: 'warning',
    title: `New Data Protection Request: ${pr.request_code}`,
    message: `${user.name} submitted a ${request_type.replace(/_/g, ' ')} request (Due: ${pr.due_date}).`,
    reference_id: pr.id,
  });

  storageManager.saveImmediate();
  res.status(201).json({ success: true, privacyRequest: pr });
});

complianceRouter.get('/api/privacy-requests/my', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = getCollections();
  const list = (db.privacyRequests || []).filter(
    (p) => p.user_id === user.id || (user.associated_patient_id && p.customer_id === user.associated_patient_id)
  );
  res.json({ success: true, requests: list });
});

complianceRouter.get('/api/compliance/privacy-requests', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Forbidden: Only Klinik SuperAdmin / DPO team may view the Data Protection Request Register.' });
  }
  const db = getCollections();
  res.json({ success: true, requests: db.privacyRequests || [] });
});

complianceRouter.put('/api/compliance/privacy-requests/:id', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Forbidden: SuperAdmin / DPO authority required.' });
  }
  const db = getCollections();
  const pr = (db.privacyRequests || []).find((p) => p.id === req.params.id);
  if (!pr) return res.status(404).json({ error: 'Privacy request not found.' });

  const {
    identity_verified,
    status,
    assigned_to_name,
    lawful_retention_basis,
    response_summary,
  } = req.body;

  if (
    (status === 'REJECTED_STATUTORY_RETENTION' || status === 'PARTIALLY_FULFILLED') &&
    pr.request_type === 'delete_data' &&
    !String(lawful_retention_basis || pr.lawful_retention_basis || '').trim()
  ) {
    return res.status(400).json({
      error: 'Lawful retention justification (e.g., PPB pharmacy dispensing record retention, tax law, or audit obligation) is required when refusing or limiting erasure.',
    });
  }

  const now = new Date().toISOString();
  if (identity_verified !== undefined) {
    pr.identity_verified = Boolean(identity_verified);
    if (pr.identity_verified && !pr.identity_verified_at) {
      pr.identity_verified_by = user.name;
      pr.identity_verified_at = now;
      if (pr.status === 'SUBMITTED') pr.status = 'IDENTITY_VERIFIED';
    }
  }
  if (status) pr.status = status;
  if (assigned_to_name) {
    pr.assigned_to_id = user.id;
    pr.assigned_to_name = assigned_to_name;
  }
  if (lawful_retention_basis !== undefined) pr.lawful_retention_basis = lawful_retention_basis;
  if (response_summary !== undefined) pr.response_summary = response_summary;
  if (['COMPLETED', 'PARTIALLY_FULFILLED', 'REJECTED_STATUTORY_RETENTION'].includes(pr.status)) {
    pr.completed_at = now;
  }
  pr.updated_at = now;

  appendComplianceAudit(
    'klinik_platform',
    { id: user.id, name: user.name, role: user.role },
    'PRIVACY_REQUEST_UPDATED',
    'info',
    `Privacy DSR ${pr.request_code} updated to ${pr.status} (Identity verified: ${pr.identity_verified}).`,
    req.ip || '127.0.0.1'
  );

  addComplianceNotification({
    recipient_role: 'customer',
    recipient_user_id: pr.user_id,
    category: 'privacy_request',
    severity: 'info',
    title: `Data Protection Request Update: ${pr.request_code}`,
    message: `Status: ${pr.status.replace(/_/g, ' ')}. ${response_summary || lawful_retention_basis || ''}`,
    reference_id: pr.id,
  });

  storageManager.saveImmediate();
  res.json({ success: true, privacyRequest: pr });
});

// ==========================================
// 9. COMPLIANCE NOTIFICATIONS & AUDIT LOGS
// ==========================================

complianceRouter.get('/api/compliance/notifications', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = getCollections();

  const list = (db.complianceNotifications || []).filter((n) => {
    if (user.role === 'superadmin') return n.recipient_role === 'superadmin';
    if (user.role === 'patient') {
      return (
        n.recipient_role === 'customer' &&
        (!n.recipient_user_id || n.recipient_user_id === user.id || n.recipient_user_id === user.associated_patient_id)
      );
    }
    if (user.role === 'courier') return n.recipient_role === 'courier';
    return n.recipient_role === 'pharmacy' && n.pharmacy_id === user.pharmacy_id;
  });

  res.json({ success: true, notifications: list });
});

complianceRouter.post('/api/compliance/notifications/:id/read', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = getCollections();
  const notif = (db.complianceNotifications || []).find((n) => n.id === req.params.id);
  if (notif) {
    notif.is_read = true;
    storageManager.saveImmediate();
  }
  res.json({ success: true });
});

complianceRouter.get('/api/compliance/audit-logs', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Forbidden: Only SuperAdmin may access the Compliance Audit Register.' });
  }
  const db = getCollections();
  res.json({ success: true, logs: db.auditLogs.slice(0, 300) });
});
