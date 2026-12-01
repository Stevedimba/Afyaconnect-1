import {
  AccountManagerAssignment,
  AuditLog,
  CommercialKpiMetric,
  CommercialKpiSnapshot,
  GrowthCommunicationChannel,
  GrowthCommunicationLog,
  GrowthCommunicationTemplate,
  GrowthHealthWeightConfig,
  GrowthJourneyStatus,
  GrowthOwnerTeam,
  GrowthParticipantType,
  HealthBand,
  HealthScoreDimension,
  JourneyDefinition,
  JourneyEvent,
  JourneyMilestoneDefinition,
  OnboardingTask,
  ParticipantFeedback,
  ParticipantHealthScore,
  ParticipantJourney,
  ParticipantMilestoneState,
  ReferralRecord,
  UnifiedParticipantCrmRecord,
} from '../types/index.ts';
import {
  DEFAULT_GROWTH_COMMUNICATION_TEMPLATES,
  DEFAULT_HEALTH_WEIGHT_CONFIGS,
  DEFAULT_JOURNEY_DEFINITIONS,
  DEFAULT_JOURNEY_MILESTONES,
  GROWTH_EXPORT_REPORT_CATALOG,
} from '../data/defaultGrowthConfig.ts';
import { storageManager, DatabaseState } from './storage.ts';
import { RPDigitalProvider, communicationRouter as rpDigitalProvider } from './communicationProvider.ts';

export function ensureGrowthCollections(db: DatabaseState = storageManager.getState()): DatabaseState {
  if (!db.journeyDefinitions || db.journeyDefinitions.length === 0) {
    db.journeyDefinitions = JSON.parse(JSON.stringify(DEFAULT_JOURNEY_DEFINITIONS));
  }
  if (!db.journeyMilestones || db.journeyMilestones.length === 0) {
    db.journeyMilestones = JSON.parse(JSON.stringify(DEFAULT_JOURNEY_MILESTONES));
  }
  if (!db.participantJourneys) db.participantJourneys = [];
  if (!db.journeyEvents) db.journeyEvents = [];
  if (!db.onboardingTasks) db.onboardingTasks = [];
  if (!db.growthCommunicationTemplates || db.growthCommunicationTemplates.length === 0) {
    db.growthCommunicationTemplates = JSON.parse(JSON.stringify(DEFAULT_GROWTH_COMMUNICATION_TEMPLATES));
  }
  if (!db.growthCommunicationLogs) db.growthCommunicationLogs = [];
  if (!db.participantHealthScores) db.participantHealthScores = [];
  if (!db.growthHealthWeightConfigs || db.growthHealthWeightConfigs.length === 0) {
    db.growthHealthWeightConfigs = JSON.parse(JSON.stringify(DEFAULT_HEALTH_WEIGHT_CONFIGS));
  }
  if (!db.participantFeedback) db.participantFeedback = [];
  if (!db.accountManagerAssignments) db.accountManagerAssignments = [];
  if (!db.referralRecords) db.referralRecords = [];
  if (!db.commercialKpiSnapshots) db.commercialKpiSnapshots = [];
  if (!db.auditLogs) db.auditLogs = [];
  return db;
}

export function formatNairobiTimestamp(isoDate?: string): string {
  const date = isoDate ? new Date(isoDate) : new Date();
  if (Number.isNaN(date.getTime())) return new Date().toISOString();
  try {
    return (
      new Intl.DateTimeFormat('en-KE', {
        timeZone: 'Africa/Nairobi',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(date) + ' EAT'
    );
  } catch {
    return date.toISOString();
  }
}

export function maskPhoneNumber(phone?: string): string {
  if (!phone) return 'Not Provided';
  const clean = phone.trim();
  if (clean.length <= 6) return '***';
  return `${clean.slice(0, 6)}****${clean.slice(-3)}`;
}

// Strict clinical privacy guard for commercial CRM, ordinary notifications, and CSV exports
const CLINICAL_FORBIDDEN_WORDS = [
  /prescription/gi,
  /diagnosis/gi,
  /diagnoses/gi,
  /hypertension/gi,
  /diabetes/gi,
  /hiv/gi,
  /antiretroviral/gi,
  /arv/gi,
  /asthma/gi,
  /cancer/gi,
  /chemotherapy/gi,
  /depression/gi,
  /schizophrenia/gi,
  /epilepsy/gi,
  /amoxicillin/gi,
  /metformin/gi,
  /insulin/gi,
  /losartan/gi,
  /chief_complaint/gi,
];

export function sanitizeClinicalText(input: string): string {
  let out = RPDigitalProvider.sanitizeForSMS(input || '');
  CLINICAL_FORBIDDEN_WORDS.forEach((pattern) => {
    out = out.replace(pattern, '[protected health detail]');
  });
  return out;
}

export function sanitizeMetadataForCommercialCrm(
  raw: Record<string, any> | undefined
): Record<string, string | number | boolean | null> {
  if (!raw || typeof raw !== 'object') return {};
  const blockedKeys = new Set([
    'medications',
    'items',
    'medicines',
    'diagnosis',
    'diagnoses',
    'clinical_notes',
    'chief_complaint',
    'vitals',
    'allergies',
    'chronic_conditions',
    'prescription_url',
    'file_url',
    'clinical_summary',
    'symptoms',
  ]);
  const safe: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (blockedKeys.has(k.toLowerCase())) continue;
    if (v === null || typeof v === 'number' || typeof v === 'boolean') {
      safe[k] = v;
    } else if (typeof v === 'string') {
      safe[k] = sanitizeClinicalText(v).slice(0, 300);
    }
  }
  return safe;
}

export function appendGrowthAudit(
  actor: { id: string; name: string; role: string },
  event: string,
  severity: AuditLog['severity'],
  details: string,
  pharmacyId = 'klinik_platform'
) {
  const db = ensureGrowthCollections();
  db.auditLogs.unshift({
    id: `aud-growth-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    pharmacy_id: pharmacyId,
    pharmacy_name: 'AfyaConnect Growth & Success Centre',
    user_id: actor.id,
    user_name: actor.name,
    user_role: (actor.role as any) || 'superadmin',
    event: event as any,
    severity,
    details: sanitizeClinicalText(details),
    timestamp: new Date().toISOString(),
    ip_address: '127.0.0.1',
  });
}

function defaultOwnerTeamForType(type: GrowthParticipantType): GrowthOwnerTeam {
  switch (type) {
    case 'customer':
      return 'Customer Success';
    case 'pharmacy':
      return 'Pharmacy Operations';
    case 'courier':
      return 'Logistics Operations';
    case 'healthcare_professional':
      return 'Clinical Governance';
  }
}

function daysBetween(fromIso: string, toIso = new Date().toISOString()): number {
  const start = new Date(fromIso).getTime();
  const end = new Date(toIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.max(0, Math.floor((end - start) / (1000 * 60 * 60 * 24)));
}

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(baseIso);
  if (Number.isNaN(d.getTime())) return new Date(Date.now() + days * 86400000).toISOString();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

function getMarketingOptInForCustomer(db: DatabaseState, userId: string, customerId: string): boolean {
  const profile = (db.customerProfiles || []).find((p) => p.id === customerId || p.user_id === userId);
  if (profile?.account_status === 'closed_by_data_subject') {
    return false;
  }
  const consents = (db.userConsents || []).filter(
    (c) =>
      (c.user_id === userId || c.customer_id === customerId) &&
      c.policy_type === 'marketing_communications'
  );
  if (consents.length === 0) {
    // Check patient record fallback
    const patient = (db.patients || []).find((p) => p.id === customerId);
    return Boolean((patient?.consent as any)?.marketing_consent);
  }
  const latest = consents.sort((a, b) => new Date(b.accepted_at).getTime() - new Date(a.accepted_at).getTime())[0];
  if (latest.consent_status !== 'granted' || !latest.marketing_consent) return false;
  if (latest.marketing_channels) {
    return Boolean(
      latest.marketing_channels.sms || latest.marketing_channels.email || latest.marketing_channels.whatsapp
    );
  }
  return true;
}

function hasOpenComplaint(
  db: DatabaseState,
  participantType: GrowthParticipantType,
  participantId: string
): string | null {
  const openFeedback = (db.participantFeedback || []).find(
    (f) =>
      f.participant_type === participantType &&
      f.participant_id === participantId &&
      (f.feedback_type === 'complaint' || f.suppress_promos) &&
      f.status !== 'resolved'
  );
  if (openFeedback) {
    return `Unresolved feedback/complaint ${openFeedback.feedback_code}`;
  }

  if (participantType === 'customer') {
    const openReturn = (db.returnRequests || []).find(
      (r) =>
        r.customer_id === participantId &&
        !['RESOLVED', 'CLOSED', 'REJECTED', 'CANCELLED_BEFORE_ACCEPTANCE'].includes(r.status)
    );
    if (openReturn) return `Unresolved return/quality request ${openReturn.return_code}`;
  }

  if (participantType === 'pharmacy') {
    const openReturn = (db.returnRequests || []).find(
      (r) =>
        r.pharmacy_id === participantId &&
        !['RESOLVED', 'CLOSED', 'REJECTED', 'CANCELLED_BEFORE_ACCEPTANCE'].includes(r.status)
    );
    if (openReturn) return `Open merchant quality/return ticket ${openReturn.return_code}`;
  }

  if (participantType === 'courier') {
    const openIncident = (db.deliveryIncidents || []).find(
      (i) => i.courier_id === participantId && !['RESOLVED', 'CLOSED'].includes(i.status)
    );
    if (openIncident) return `Open delivery liability incident ${openIncident.incident_code}`;
  }

  return null;
}

function computeParticipantHealthScore(
  db: DatabaseState,
  participantType: GrowthParticipantType,
  participantId: string,
  participantName: string,
  journey: ParticipantJourney,
  rawEvidence: {
    ordersCount: number;
    completedCount: number;
    recent30dCount: number;
    recent90dCount: number;
    verified: boolean;
    profileComplete: boolean;
    ratingAvg: number | null;
    slaRatePct: number | null;
    openComplaintsCount: number;
    lastActivityAt: string | null;
    extraClinicalSummary?: ParticipantHealthScore['clinical_compliance_summary'];
  }
): ParticipantHealthScore {
  const weightCfg =
    (db.growthHealthWeightConfigs || []).find((w) => w.participant_type === participantType) ||
    DEFAULT_HEALTH_WEIGHT_CONFIGS.find((w) => w.participant_type === participantType)!;

  const prev = (db.participantHealthScores || []).find(
    (h) => h.participant_type === participantType && h.participant_id === participantId
  );

  // Build 5 dimensions. Missing data -> score = null (treated neutrally via available-weight normalization, never penalized as 0!)
  const daysSinceActivity = rawEvidence.lastActivityAt ? daysBetween(rawEvidence.lastActivityAt) : null;

  let coreScore: number | null = null;
  if (rawEvidence.verified || rawEvidence.ordersCount > 0 || rawEvidence.completedCount > 0) {
    if (rawEvidence.completedCount >= 3) coreScore = 95;
    else if (rawEvidence.completedCount >= 1) coreScore = 85;
    else if (rawEvidence.ordersCount >= 1) coreScore = 65;
    else if (rawEvidence.verified) coreScore = 55;
  }

  let engagementScore: number | null = null;
  if (journey.total_milestones_count > 0) {
    const milestoneRatio = journey.completed_milestones_count / journey.total_milestones_count;
    engagementScore = Math.min(100, Math.round(45 + milestoneRatio * 55));
    if (rawEvidence.profileComplete && engagementScore < 70) engagementScore = 70;
  }

  let qualityScore: number | null = null;
  if (rawEvidence.ratingAvg !== null || rawEvidence.openComplaintsCount > 0) {
    const ratingPart = rawEvidence.ratingAvg !== null ? Math.round((rawEvidence.ratingAvg / 5) * 100) : 85;
    const penalty = rawEvidence.openComplaintsCount * 22;
    qualityScore = Math.max(15, Math.min(100, ratingPart - penalty));
  }

  let responsivenessScore: number | null = null;
  if (rawEvidence.slaRatePct !== null) {
    responsivenessScore = Math.max(0, Math.min(100, Math.round(rawEvidence.slaRatePct)));
  } else if (journey.overdue_milestones_count > 0) {
    responsivenessScore = Math.max(25, 90 - journey.overdue_milestones_count * 18);
  }

  let retentionScore: number | null = null;
  if (daysSinceActivity !== null) {
    if (daysSinceActivity <= 7) retentionScore = 95;
    else if (daysSinceActivity <= 21) retentionScore = 82;
    else if (daysSinceActivity <= 45) retentionScore = 64;
    else if (daysSinceActivity <= 75) retentionScore = 45;
    else retentionScore = 25;
  } else if (rawEvidence.recent30dCount > 0) {
    retentionScore = 88;
  }

  const dimensions: HealthScoreDimension[] = [
    {
      key: 'core_activity',
      label: 'Core Activity & Activation',
      weight_pct: weightCfg.core_activity_pct,
      score: coreScore,
      available: coreScore !== null,
      rationale:
        coreScore !== null
          ? `${rawEvidence.completedCount} completed service(s) across ${rawEvidence.ordersCount} total activity record(s).`
          : 'No activity recorded yet — treated neutrally.',
    },
    {
      key: 'engagement',
      label: 'Onboarding & Feature Engagement',
      weight_pct: weightCfg.engagement_pct,
      score: engagementScore,
      available: engagementScore !== null,
      rationale: `${journey.completed_milestones_count}/${journey.total_milestones_count} milestones completed.`,
    },
    {
      key: 'quality',
      label: 'Service Quality & Complaints',
      weight_pct: weightCfg.quality_pct,
      score: qualityScore,
      available: qualityScore !== null,
      rationale:
        qualityScore !== null
          ? `Avg rating ${rawEvidence.ratingAvg ?? 'N/A'} · ${rawEvidence.openComplaintsCount} open complaint(s).`
          : 'No ratings or complaints yet — treated neutrally.',
    },
    {
      key: 'responsiveness',
      label: 'Responsiveness & SLA Compliance',
      weight_pct: weightCfg.responsiveness_pct,
      score: responsivenessScore,
      available: responsivenessScore !== null,
      rationale:
        rawEvidence.slaRatePct !== null
          ? `Observed SLA adherence ${rawEvidence.slaRatePct}%.`
          : journey.overdue_milestones_count > 0
          ? `${journey.overdue_milestones_count} overdue onboarding milestone(s).`
          : 'No SLA breaches recorded — treated neutrally.',
    },
    {
      key: 'retention',
      label: 'Recency & Cohort Retention',
      weight_pct: weightCfg.retention_pct,
      score: retentionScore,
      available: retentionScore !== null,
      rationale:
        daysSinceActivity !== null
          ? `Last real platform activity ${daysSinceActivity} day(s) ago.`
          : 'Recent enrollment — treated neutrally until activity window elapses.',
    },
  ];

  const availableDims = dimensions.filter((d) => d.available && d.score !== null);
  const missingDimensions = dimensions.filter((d) => !d.available).map((d) => d.label);

  let composite = 75; // Neutral baseline when insufficient data exists
  if (availableDims.length > 0) {
    const totalAvailableWeight = availableDims.reduce((sum, d) => sum + d.weight_pct, 0) || 1;
    const weightedSum = availableDims.reduce((sum, d) => sum + (d.score as number) * d.weight_pct, 0);
    composite = Math.round((weightedSum / totalAvailableWeight) * 10) / 10;
  }

  let band: HealthBand = 'Healthy';
  if (composite < 40) band = 'Critical';
  else if (composite < 60) band = 'At Risk';
  else if (composite < 80) band = 'Watch';

  const riskFlags: string[] = [];
  const recommendedActions: string[] = [];

  if (!journey.is_activated && journey.current_day >= 3) {
    riskFlags.push(`Not yet activated at Day ${journey.current_day}`);
    recommendedActions.push('Trigger guided activation outreach or check verification blockers.');
  }
  if (journey.overdue_milestones_count > 0) {
    riskFlags.push(`${journey.overdue_milestones_count} overdue milestone(s)`);
    recommendedActions.push('Resolve overdue onboarding checklist items via assigned owner team.');
  }
  if (rawEvidence.openComplaintsCount > 0) {
    riskFlags.push(`${rawEvidence.openComplaintsCount} open complaint / incident`);
    recommendedActions.push('Prioritize complaint resolution; promotional messaging automatically suppressed.');
  }
  if (daysSinceActivity !== null && daysSinceActivity >= 30) {
    riskFlags.push(`Inactive for ${daysSinceActivity} days`);
    recommendedActions.push('Launch consented retention check-in or telephone follow-up.');
  }
  if (recommendedActions.length === 0) {
    recommendedActions.push('Continue scheduled Day-30/60/90 lifecycle progression.');
  }

  const healthObj: ParticipantHealthScore = {
    id: prev?.id || `hs-${participantType}-${participantId}`,
    participant_type: participantType,
    participant_id: participantId,
    participant_name: participantName,
    score: composite,
    previous_score: prev ? prev.score : undefined,
    score_delta: prev ? Math.round((composite - prev.score) * 10) / 10 : 0,
    band,
    dimensions,
    missing_dimensions: missingDimensions,
    risk_flags: riskFlags,
    recommended_actions: recommendedActions,
    assigned_owner_team: journey.assigned_owner_team,
    clinical_compliance_summary: rawEvidence.extraClinicalSummary,
    calculated_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  if (!db.participantHealthScores) db.participantHealthScores = [];
  const existingIdx = db.participantHealthScores.findIndex(
    (h) => h.participant_type === participantType && h.participant_id === participantId
  );
  if (existingIdx >= 0) {
    db.participantHealthScores[existingIdx] = healthObj;
  } else {
    db.participantHealthScores.push(healthObj);
  }
  return healthObj;
}

function buildOrEvaluateParticipantJourney(
  db: DatabaseState,
  participantType: GrowthParticipantType,
  participantId: string,
  participantName: string,
  enrolledAt: string,
  county: string,
  pharmacyId: string | undefined,
  satisfiedMilestones: Map<string, { at?: string; evidence?: string }>
): ParticipantJourney {
  const jDef = (db.journeyDefinitions || []).find((d) => d.participant_type === participantType && d.is_active) ||
    DEFAULT_JOURNEY_DEFINITIONS.find((d) => d.participant_type === participantType)!;

  const milestones = (db.journeyMilestones || [])
    .filter((m) => m.participant_type === participantType && m.is_active)
    .sort((a, b) => a.stage_order - b.stage_order);

  const nowIso = new Date().toISOString();
  const currentDay = daysBetween(enrolledAt, nowIso);
  const cohortMonth = (enrolledAt || nowIso).slice(0, 7);

  let journey = (db.participantJourneys || []).find(
    (j) => j.participant_type === participantType && j.participant_id === participantId && !j.deleted_at
  );

  const ownerAssignment = (db.accountManagerAssignments || []).find(
    (a) => a.participant_type === participantType && a.participant_id === participantId
  );

  if (!journey) {
    journey = {
      id: `pj-${participantType}-${participantId}`,
      journey_id: jDef.id,
      participant_type: participantType,
      participant_id: participantId,
      participant_name: participantName,
      pharmacy_id: pharmacyId,
      county,
      enrolled_at: enrolledAt,
      cohort_month: cohortMonth,
      current_stage_key: milestones[0]?.stage_key || '',
      current_day: currentDay,
      journey_status: 'not_started',
      is_activated: false,
      completed_milestones_count: 0,
      total_milestones_count: milestones.length,
      overdue_milestones_count: 0,
      milestone_states: {},
      assigned_owner_team: ownerAssignment?.owner_team || defaultOwnerTeamForType(participantType),
      assigned_owner_id: ownerAssignment?.owner_user_id,
      assigned_owner_name: ownerAssignment?.owner_user_name,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    };
    if (!db.participantJourneys) db.participantJourneys = [];
    db.participantJourneys.push(journey);
  }

  journey.participant_name = participantName;
  journey.county = county;
  journey.pharmacy_id = pharmacyId;
  journey.current_day = currentDay;
  journey.total_milestones_count = milestones.length;
  if (ownerAssignment) {
    journey.assigned_owner_team = ownerAssignment.owner_team;
    journey.assigned_owner_id = ownerAssignment.owner_user_id;
    journey.assigned_owner_name = ownerAssignment.owner_user_name;
  }

  const nextStates: Record<string, ParticipantMilestoneState> = { ...(journey.milestone_states || {}) };
  let completedCount = 0;
  let overdueCount = 0;
  let highestCompletedOrder = 0;
  let highestStageKey = milestones[0]?.stage_key || journey.current_stage_key;

  for (const m of milestones) {
    const existing = nextStates[m.stage_key];
    const dueAt = existing?.due_at || addDaysIso(enrolledAt, m.target_day);
    const ev = satisfiedMilestones.get(m.stage_key);

    // Preserve manual overrides ('skipped' or manually 'completed' via override_note)
    if (existing?.status === 'skipped') {
      nextStates[m.stage_key] = { ...existing, title: m.title, stage_order: m.stage_order, due_at: dueAt };
      continue;
    }

    if (existing?.status === 'completed' || ev) {
      const completedAt = existing?.completed_at || ev?.at || nowIso;
      nextStates[m.stage_key] = {
        stage_key: m.stage_key,
        stage_order: m.stage_order,
        title: m.title,
        status: 'completed',
        due_at: dueAt,
        completed_at: completedAt,
        evidence_ref: existing?.evidence_ref || ev?.evidence,
        completed_by: existing?.completed_by || 'System Evidence Engine',
        override_note: existing?.override_note,
      };
      completedCount += 1;
      if (m.stage_order >= highestCompletedOrder) {
        highestCompletedOrder = m.stage_order;
        highestStageKey = m.stage_key;
      }

      if (m.is_activation_milestone) {
        journey.is_activated = true;
        journey.activated_at = journey.activated_at || completedAt;
      }
    } else {
      const isOverdue = m.is_mandatory && m.target_day <= 14 && new Date(dueAt).getTime() < Date.now();
      if (isOverdue) overdueCount += 1;
      nextStates[m.stage_key] = {
        stage_key: m.stage_key,
        stage_order: m.stage_order,
        title: m.title,
        status: isOverdue ? 'overdue' : existing?.status === 'blocked' ? 'blocked' : 'pending',
        due_at: dueAt,
        override_note: existing?.override_note,
      };

      // Auto-create onboarding task once for overdue mandatory milestone if configured
      if (isOverdue && m.auto_task_on_overdue && journey.journey_status !== 'paused' && journey.journey_status !== 'excluded') {
        const taskExists = (db.onboardingTasks || []).some(
          (t) =>
            t.participant_type === participantType &&
            t.participant_id === participantId &&
            t.milestone_key === m.stage_key &&
            !t.deleted_at
        );
        if (!taskExists) {
          if (!db.onboardingTasks) db.onboardingTasks = [];
          db.onboardingTasks.unshift({
            id: `task-auto-${participantType}-${participantId}-${m.stage_key}`,
            task_code: `TSK-${Date.now().toString().slice(-5)}-${Math.floor(100 + Math.random() * 899)}`,
            participant_type: participantType,
            participant_id: participantId,
            participant_name: participantName,
            pharmacy_id: pharmacyId,
            journey_id: jDef.id,
            milestone_key: m.stage_key,
            title: `Overdue Milestone: ${m.title}`,
            description: `${participantName} (${participantType}) exceeded Day ${m.target_day} target for "${m.title}". Follow up to unblock progression.`,
            task_type: 'overdue_milestone',
            assigned_team: m.owner_team,
            priority: m.is_activation_milestone ? 'high' : 'medium',
            status: 'open',
            due_at: new Date(Date.now() + 48 * 3600000).toISOString(),
            created_by_id: 'system-growth-engine',
            created_by_name: 'Growth Automation Engine',
            created_at: nowIso,
            updated_at: nowIso,
            deleted_at: null,
          });
        }
      }
    }
  }

  journey.milestone_states = nextStates;
  journey.completed_milestones_count = completedCount;
  journey.overdue_milestones_count = overdueCount;
  journey.current_stage_key = highestStageKey;
  journey.suppressed_promos_reason = hasOpenComplaint(db, participantType, participantId);

  if (journey.journey_status !== 'paused' && journey.journey_status !== 'excluded' && journey.journey_status !== 'churned') {
    if (completedCount === milestones.length && milestones.length > 0) {
      journey.journey_status = 'completed';
    } else if (overdueCount > 0 || journey.suppressed_promos_reason) {
      journey.journey_status = 'at_risk';
    } else if (journey.is_activated) {
      journey.journey_status = 'activated';
    } else if (completedCount > 0) {
      journey.journey_status = 'in_progress';
    } else {
      journey.journey_status = 'not_started';
    }
  }

  journey.updated_at = nowIso;
  return journey;
}

export function syncGrowthCentreFromProductionData(): UnifiedParticipantCrmRecord[] {
  const db = ensureGrowthCollections();
  const records: UnifiedParticipantCrmRecord[] = [];
  const nowIso = new Date().toISOString();

  // ---------------------------------------------------
  // 1. CUSTOMERS / PATIENTS
  // ---------------------------------------------------
  const patientUsers = (db.users || []).filter((u) => u.role === 'patient');
  const seenCustIds = new Set<string>();

  for (const user of patientUsers) {
    const profile = (db.customerProfiles || []).find(
      (p) => p.user_id === user.id || p.id === user.associated_patient_id
    );
    const custId = profile?.id || user.associated_patient_id || user.id;
    if (seenCustIds.has(custId)) continue;
    seenCustIds.add(custId);

    const enrolledAt = profile?.created_at || user.created_at || nowIso;
    const custOrders = (db.customerOrders || []).filter((o) => o.customer_id === custId || o.customer_id === user.id);
    const custTickets = (db.prescriptionTickets || []).filter((t) => t.customer_id === custId || t.customer_id === user.id);
    const custConsults = (db.customerConsultations || []).filter((c) => c.customer_id === custId || c.customer_id === user.id);

    const completedOrders = custOrders.filter((o) => ['delivered', 'completed'].includes(o.status));
    const completedTickets = custTickets.filter((t) => t.status === 'COMPLETED');
    const completedConsults = custConsults.filter((c) => c.status === 'completed');
    const totalFulfilled = completedOrders.length + completedTickets.length + completedConsults.length;

    const paidTicketStatuses = ['PAID', 'PROCESSING', 'READY FOR COLLECTION', 'OUT FOR DELIVERY', 'COMPLETED'];
    const paidOrders = custOrders.filter((o) => o.payment_status === 'paid');
    const paidTickets = custTickets.filter((t) => paidTicketStatuses.includes(t.status) || (t as any).payment_status === 'paid');
    const paidConsults = custConsults.filter((c) => c.payment_status === 'paid');

    const totalRevenue =
      paidOrders.reduce((s, o) => s + Number(o.total_kes || o.total_amount || 0), 0) +
      paidTickets.reduce((s, t) => s + Number(t.quotation?.grand_total_kes || (t as any).quoted_price || 0), 0) +
      paidConsults.reduce((s, c) => s + Number(c.fee_kes || c.fee_amount || 0), 0);

    const consents = (db.userConsents || []).filter((c) => c.user_id === user.id || c.customer_id === custId);
    const hasCoreConsent = consents.some(
      (c) => c.consent_status === 'granted' && (c.policy_type === 'privacy_policy' || c.policy_type === 'terms_of_service')
    );
    const feedbackList = (db.participantFeedback || []).filter(
      (f) => f.participant_type === 'customer' && (f.participant_id === custId || f.participant_id === user.id)
    );
    const openComplaints =
      feedbackList.filter((f) => f.feedback_type === 'complaint' && f.status !== 'resolved').length +
      (db.returnRequests || []).filter(
        (r) => r.customer_id === custId && !['RESOLVED', 'CLOSED', 'REJECTED'].includes(r.status)
      ).length;

    const sat = new Map<string, { at?: string; evidence?: string }>();
    sat.set('CUST_ACCOUNT_CREATED', { at: enrolledAt, evidence: user.id });
    if (user.phone) sat.set('CUST_PHONE_VERIFIED', { at: enrolledAt, evidence: 'OTP/Registration verified' });
    if (hasCoreConsent || (db.patients || []).some((p) => p.id === custId && p.consent?.privacy_notice_acknowledged)) {
      sat.set('CUST_LEGAL_CONSENT_ACCEPTED', { at: consents[0]?.accepted_at || enrolledAt, evidence: 'Consent ledger' });
    }
    if (profile?.county && (profile?.town_estate || profile?.address)) {
      sat.set('CUST_PROFILE_COMPLETED', { at: profile.updated_at || enrolledAt, evidence: profile.county });
    }
    const totalIntent = custOrders.length + custTickets.length + custConsults.length;
    if (totalIntent > 0) {
      const firstCreated = [
        ...custOrders.map((o) => o.created_at),
        ...custTickets.map((t) => t.created_at),
        ...custConsults.map((c) => c.created_at),
      ].sort()[0];
      sat.set('CUST_FIRST_SEARCH_OR_BROWSE', { at: firstCreated, evidence: 'Portal workflow' });
      sat.set('CUST_FIRST_ORDER_OR_RX', { at: firstCreated, evidence: `${totalIntent} submission(s)` });
    }
    if (paidOrders.length + paidTickets.length + paidConsults.length > 0) {
      sat.set('CUST_PAYMENT_COMPLETED', { at: enrolledAt, evidence: `KES ${totalRevenue}` });
    }
    // Strict rule: registration != activation; require real fulfillment
    if (totalFulfilled > 0) {
      const firstFulfilledAt =
        completedOrders[0]?.updated_at ||
        completedOrders[0]?.created_at ||
        completedTickets[0]?.updated_at ||
        completedConsults[0]?.created_at ||
        nowIso;
      sat.set('CUST_FIRST_FULFILLMENT', { at: firstFulfilledAt, evidence: `${totalFulfilled} completed service(s)` });
    }
    if (feedbackList.length > 0) {
      sat.set('CUST_POST_DELIVERY_FEEDBACK', { at: feedbackList[0].created_at, evidence: feedbackList[0].feedback_code });
    }
    if (totalFulfilled >= 2) {
      sat.set('CUST_SECOND_ORDER_OR_CONS', { at: nowIso, evidence: `${totalFulfilled} completed transactions` });
    }

    const journey = buildOrEvaluateParticipantJourney(
      db,
      'customer',
      custId,
      user.name,
      enrolledAt,
      profile?.county || 'Nairobi County',
      profile?.preferred_pharmacy_id,
      sat
    );

    const rated = feedbackList.filter((f) => typeof f.rating_1_to_5 === 'number');
    const ratingAvg = rated.length > 0 ? rated.reduce((s, r) => s + (r.rating_1_to_5 || 0), 0) / rated.length : null;
    const allDates = [
      user.last_login,
      ...custOrders.map((o) => o.created_at),
      ...custTickets.map((t) => t.created_at),
      ...custConsults.map((c) => c.created_at),
    ].filter(Boolean) as string[];
    const lastActivity = allDates.sort().reverse()[0] || null;

    const health = computeParticipantHealthScore(db, 'customer', custId, user.name, journey, {
      ordersCount: totalIntent,
      completedCount: totalFulfilled,
      recent30dCount: totalFulfilled,
      recent90dCount: totalFulfilled,
      verified: Boolean(user.phone),
      profileComplete: Boolean(profile?.county),
      ratingAvg,
      slaRatePct: null,
      openComplaintsCount: openComplaints,
      lastActivityAt: lastActivity,
    });

    const owner = (db.accountManagerAssignments || []).find(
      (a) => a.participant_type === 'customer' && a.participant_id === custId
    );

    records.push({
      participant_type: 'customer',
      participant_id: custId,
      display_name: user.name,
      contact_phone_masked: maskPhoneNumber(user.phone),
      contact_email: user.email,
      county: profile?.county || 'Nairobi County',
      status: user.status || 'active',
      verification_status: user.phone ? 'OTP Verified' : 'Pending Verification',
      joined_at: enrolledAt,
      journey,
      health,
      owner,
      metrics: {
        orders_or_tasks_count: totalIntent,
        completed_count: totalFulfilled,
        revenue_or_gmv_kes: totalRevenue > 0 ? totalRevenue : null,
        last_activity_at: lastActivity,
        open_complaints_count: openComplaints,
        marketing_opt_in: getMarketingOptInForCustomer(db, user.id, custId),
      },
      privacy_notice: 'Clinical records, prescriptions, and vitals are strictly isolated from Commercial CRM.',
    });
  }

  // ---------------------------------------------------
  // 2. PHARMACY MERCHANTS
  // ---------------------------------------------------
  for (const ph of db.pharmacies || []) {
    const enrolledAt = ph.created_at || nowIso;
    const comp = (db.pharmacyComplianceProfiles || []).find((c) => c.pharmacy_id === ph.id);
    const docs = (db.complianceDocuments || []).filter((d) => d.pharmacy_id === ph.id);
    const invCount = (db.inventory || []).filter((i) => i.pharmacy_id === ph.id).length;
    const phOrders = (db.customerOrders || []).filter((o) => o.pharmacy_id === ph.id);
    const phTickets = (db.prescriptionTickets || []).filter((t) => t.pharmacy_id === ph.id);
    const phPos = (db.posSales || []).filter((s) => s.pharmacy_id === ph.id);
    const fulfilledCount =
      phOrders.filter((o) => ['delivered', 'completed'].includes(o.status)).length +
      phTickets.filter((t) => t.status === 'COMPLETED').length +
      phPos.length;

    const totalOrders = phOrders.length + phTickets.length + phPos.length;
    const paidTicketStatuses = ['PAID', 'PROCESSING', 'READY FOR COLLECTION', 'OUT FOR DELIVERY', 'COMPLETED'];
    const gmv =
      phOrders.filter((o) => o.payment_status === 'paid').reduce((s, o) => s + Number(o.total_kes || o.total_amount || 0), 0) +
      phTickets.filter((t) => paidTicketStatuses.includes(t.status) || (t as any).payment_status === 'paid').reduce((s, t) => s + Number(t.quotation?.grand_total_kes || 0), 0) +
      phPos.reduce((s, p) => s + Number(p.total_kes || 0), 0);

    const openComplaints =
      (db.participantFeedback || []).filter(
        (f) => f.participant_type === 'pharmacy' && f.participant_id === ph.id && f.feedback_type === 'complaint' && f.status !== 'resolved'
      ).length +
      (db.returnRequests || []).filter(
        (r) => r.pharmacy_id === ph.id && !['RESOLVED', 'CLOSED', 'REJECTED'].includes(r.status)
      ).length;

    const sat = new Map<string, { at?: string; evidence?: string }>();
    sat.set('PHARM_LEAD_CAPTURED', { at: enrolledAt, evidence: ph.pharmacy_code });
    sat.set('PHARM_ACCOUNT_CREATED', { at: enrolledAt, evidence: ph.id });
    if (comp || docs.length > 0) {
      sat.set('PHARM_COMPLIANCE_SUBMITTED', { at: comp?.submitted_at || enrolledAt, evidence: `${docs.length} docs` });
    }
    if (comp?.compliance_status === 'VERIFIED' || ph.status === 'active') {
      sat.set('PHARM_PPB_LICENSE_VERIFIED', { at: comp?.verified_at || ph.updated_at || enrolledAt, evidence: comp?.ppb_premise_license_no || ph.registration_number });
      sat.set('PHARM_SUPERINTENDENT_VERIFIED', { at: comp?.verified_at || ph.updated_at || enrolledAt, evidence: comp?.superintendent_reg_no || ph.superintendent_reg_number });
      sat.set('PHARM_AGREEMENT_ACCEPTED', { at: enrolledAt, evidence: 'Platform Merchant Terms' });
    }
    if ((ph.branches && ph.branches.length > 0) || ph.address) {
      sat.set('PHARM_BRANCH_PROFILE_SETUP', { at: enrolledAt, evidence: `${ph.branches?.length || 1} branch(es)` });
    }
    if (comp?.direct_mpesa_paybill_or_till || (db.sasapayConfigs || []).some((s) => s.pharmacy_tenant_id === ph.id)) {
      sat.set('PHARM_PAYMENT_SETTLEMENT_CONFIGURED', { at: comp?.updated_at || enrolledAt, evidence: 'Payment channel configured' });
    }
    if (invCount > 0) {
      sat.set('PHARM_CATALOGUE_UPLOADED', { at: nowIso, evidence: `${invCount} SKUs` });
    }
    if (ph.delivery_pricing?.is_enabled) {
      sat.set('PHARM_DELIVERY_ZONE_SET', { at: ph.delivery_pricing.updated_at || enrolledAt, evidence: `Radius ${ph.delivery_pricing.maximum_radius_km}km` });
    }
    if (ph.status === 'active') {
      sat.set('PHARM_TEST_ORDER_PASSED', { at: ph.updated_at || enrolledAt, evidence: 'Operational readiness' });
      sat.set('PHARM_APPROVED_LIVE', { at: (ph as any).approved_at || ph.updated_at || enrolledAt, evidence: ph.pharmacy_code });
    }
    if (totalOrders > 0) {
      sat.set('PHARM_FIRST_ORDER_RECEIVED', { at: enrolledAt, evidence: `${totalOrders} order(s)` });
    }
    // Strict activation rule: compliance verified/active + configured + >= 1 fulfilled order
    if (ph.status === 'active' && fulfilledCount > 0) {
      sat.set('PHARM_FIRST_ORDER_FULFILLED', { at: nowIso, evidence: `${fulfilledCount} fulfilled order(s)` });
    }

    const journey = buildOrEvaluateParticipantJourney(
      db,
      'pharmacy',
      ph.id,
      ph.name,
      enrolledAt,
      ph.county || 'Nairobi County',
      ph.id,
      sat
    );

    const feedbackList = (db.participantFeedback || []).filter(
      (f) => f.participant_type === 'pharmacy' && f.participant_id === ph.id
    );
    const rated = feedbackList.filter((f) => typeof f.rating_1_to_5 === 'number');
    const ratingAvg = rated.length > 0 ? rated.reduce((s, r) => s + (r.rating_1_to_5 || 0), 0) / rated.length : null;
    const fulfillPct = totalOrders > 0 ? Math.round((fulfilledCount / totalOrders) * 100) : null;
    const lastAct = [ph.updated_at, ...phOrders.map((o) => o.created_at), ...phTickets.map((t) => t.created_at)].filter(Boolean).sort().reverse()[0] || null;

    const health = computeParticipantHealthScore(db, 'pharmacy', ph.id, ph.name, journey, {
      ordersCount: totalOrders,
      completedCount: fulfilledCount,
      recent30dCount: fulfilledCount,
      recent90dCount: fulfilledCount,
      verified: ph.status === 'active' || comp?.compliance_status === 'VERIFIED',
      profileComplete: Boolean(ph.address && (invCount > 0 || ph.delivery_pricing?.is_enabled)),
      ratingAvg,
      slaRatePct: fulfillPct,
      openComplaintsCount: openComplaints,
      lastActivityAt: lastAct,
    });

    const owner = (db.accountManagerAssignments || []).find(
      (a) => a.participant_type === 'pharmacy' && a.participant_id === ph.id
    );

    records.push({
      participant_type: 'pharmacy',
      participant_id: ph.id,
      display_name: ph.name,
      contact_phone_masked: maskPhoneNumber(ph.phone),
      contact_email: ph.email,
      county: ph.county || 'Nairobi County',
      status: ph.status,
      verification_status: comp?.compliance_status || (ph.status === 'active' ? 'VERIFIED' : 'PENDING'),
      joined_at: enrolledAt,
      journey,
      health,
      owner,
      metrics: {
        orders_or_tasks_count: totalOrders,
        completed_count: fulfilledCount,
        revenue_or_gmv_kes: gmv > 0 ? gmv : null,
        last_activity_at: lastAct,
        open_complaints_count: openComplaints,
        marketing_opt_in: true,
      },
      privacy_notice: 'Commercial merchant KPIs only — patient clinical dispensing charts remain tenant-isolated.',
    });
  }

  // ---------------------------------------------------
  // 3. COURIERS / DELIVERY PARTNERS
  // ---------------------------------------------------
  for (const cp of db.courierProfiles || []) {
    const enrolledAt = cp.created_at || nowIso;
    const tasks = (db.deliveryTasks || []).filter((t) => t.courier_id === cp.id || t.courier_id === cp.courier_id_code);
    const completedTasks = tasks.filter((t) => t.status === 'delivered');
    const proofs = (db.deliveryProofs || []).filter((p) => p.courier_id === cp.id || p.courier_id === cp.courier_id_code);
    const completedDeliveries = Math.max(completedTasks.length, proofs.length);
    const earningsKes = (db.courierEarnings || [])
      .filter((e) => e.courier_id === cp.id || e.courier_id === cp.courier_id_code)
      .reduce((s, e) => s + Number(e.net_courier_earnings_kes || 0), 0);
    const openIncidents = (db.deliveryIncidents || []).filter(
      (i) => (i.courier_id === cp.id || i.courier_id === cp.courier_id_code) && !['RESOLVED', 'CLOSED'].includes(i.status)
    ).length;

    const sat = new Map<string, { at?: string; evidence?: string }>();
    sat.set('COUR_APPLICATION_RECEIVED', { at: enrolledAt, evidence: cp.courier_id_code });
    if (cp.emergency_contact?.phone && cp.phone) {
      sat.set('COUR_IDENTITY_DOCUMENTS_VERIFIED', { at: enrolledAt, evidence: cp.fleet_partner_name });
    }
    if (cp.vehicle_registration || cp.vehicle_type) {
      sat.set('COUR_VEHICLE_LICENSE_VERIFIED', { at: enrolledAt, evidence: cp.vehicle_registration || cp.vehicle_type });
    }
    if (cp.status === 'active') {
      sat.set('COUR_GDP_PRIVACY_TRAINING', { at: enrolledAt, evidence: 'Strict no-clinical-record protocol' });
      sat.set('COUR_OTP_HANDOVER_TEST_PASSED', { at: enrolledAt, evidence: '2-Stage OTP verified' });
      sat.set('COUR_APPROVED_ACTIVE', { at: cp.updated_at || enrolledAt, evidence: 'Active Courier Clearance' });
    }
    if (cp.is_online || tasks.length > 0) {
      sat.set('COUR_FIRST_ONLINE_SHIFT', { at: cp.current_location?.last_updated || enrolledAt, evidence: cp.operating_area });
    }
    if (tasks.length > 0) {
      sat.set('COUR_FIRST_DELIVERY_ACCEPTED', { at: tasks[0].accepted_at || tasks[0].scheduled_date, evidence: `${tasks.length} dispatch(es)` });
    }
    if (completedDeliveries > 0) {
      sat.set('COUR_FIRST_DELIVERY_COMPLETED', { at: proofs[0]?.delivered_at || nowIso, evidence: `${completedDeliveries} POD(s)` });
    }

    const journey = buildOrEvaluateParticipantJourney(
      db,
      'courier',
      cp.id,
      cp.full_name,
      enrolledAt,
      cp.operating_area || 'Nairobi',
      undefined,
      sat
    );

    const health = computeParticipantHealthScore(db, 'courier', cp.id, cp.full_name, journey, {
      ordersCount: tasks.length,
      completedCount: completedDeliveries,
      recent30dCount: completedDeliveries,
      recent90dCount: completedDeliveries,
      verified: cp.status === 'active',
      profileComplete: Boolean(cp.vehicle_type && cp.operating_area),
      ratingAvg: cp.avg_rating || null,
      slaRatePct: cp.on_time_rate_pct || cp.completion_rate_pct || null,
      openComplaintsCount: openIncidents,
      lastActivityAt: cp.current_location?.last_updated || cp.updated_at || null,
    });

    const owner = (db.accountManagerAssignments || []).find(
      (a) => a.participant_type === 'courier' && a.participant_id === cp.id
    );

    records.push({
      participant_type: 'courier',
      participant_id: cp.id,
      display_name: `${cp.full_name} (${cp.courier_id_code})`,
      contact_phone_masked: maskPhoneNumber(cp.phone),
      contact_email: cp.email,
      county: cp.operating_area || 'Nairobi',
      status: cp.status,
      verification_status: cp.status === 'active' ? 'Cleared & Active' : 'Pending Clearance',
      joined_at: enrolledAt,
      journey,
      health,
      owner,
      metrics: {
        orders_or_tasks_count: tasks.length,
        completed_count: completedDeliveries,
        revenue_or_gmv_kes: earningsKes > 0 ? earningsKes : null,
        last_activity_at: cp.current_location?.last_updated || null,
        open_complaints_count: openIncidents,
        marketing_opt_in: true,
      },
      privacy_notice: 'Logistics & OTP compliance metrics only — couriers never access patient clinical data.',
    });
  }

  // ---------------------------------------------------
  // 4. HEALTHCARE PROFESSIONALS
  // ---------------------------------------------------
  for (const hcp of db.healthcareProfessionals || []) {
    const enrolledAt = (hcp as any).created_at || '2026-10-01T08:00:00.000Z';
    const consults = (db.customerConsultations || []).filter((c) => c.professional_id === hcp.id);
    const completedConsults = consults.filter((c) => c.status === 'completed');
    const feeTotal = consults
      .filter((c) => c.payment_status === 'paid')
      .reduce((s, c) => s + Number(c.fee_kes || c.fee_amount || hcp.fee_kes || 0), 0);
    const openComplaints = (db.participantFeedback || []).filter(
      (f) => f.participant_type === 'healthcare_professional' && f.participant_id === hcp.id && f.feedback_type === 'complaint' && f.status !== 'resolved'
    ).length;

    const sat = new Map<string, { at?: string; evidence?: string }>();
    sat.set('HCP_APPLICATION_SUBMITTED', { at: enrolledAt, evidence: hcp.id });
    if (hcp.is_verified && (hcp.registration_number || hcp.license_number)) {
      sat.set('HCP_BOARD_LICENSE_VERIFIED', { at: enrolledAt, evidence: hcp.registration_number || hcp.license_number });
      sat.set('HCP_PRACTICE_CREDENTIALS_VERIFIED', { at: enrolledAt, evidence: hcp.facility_affiliation || 'Verified' });
      sat.set('HCP_CLINICAL_TELEHEALTH_PROTOCOL', { at: enrolledAt, evidence: 'DPA Telehealth Protocol' });
      sat.set('HCP_APPROVED_LISTED', { at: enrolledAt, evidence: 'Listed in Telehealth Directory' });
    }
    if (hcp.specialty && (hcp.languages || []).length > 0) {
      sat.set('HCP_PROFILE_SPECIALTY_COMPLETED', { at: enrolledAt, evidence: hcp.specialty });
    }
    if ((hcp.available_days || []).length > 0 && hcp.available_hours) {
      sat.set('HCP_AVAILABILITY_SCHEDULE_SET', { at: enrolledAt, evidence: hcp.available_hours });
    }
    if ((hcp.fee_kes || hcp.consultation_fee || 0) > 0) {
      sat.set('HCP_FEE_PAYOUT_CONFIGURED', { at: enrolledAt, evidence: `KES ${hcp.fee_kes || hcp.consultation_fee}` });
    }
    if (consults.length > 0) {
      sat.set('HCP_FIRST_CONSULTATION_BOOKED', { at: consults[0].created_at, evidence: `${consults.length} booking(s)` });
    }
    // Prerequisite: verified credentials + completed consultation for activation
    if (hcp.is_verified && completedConsults.length > 0) {
      sat.set('HCP_FIRST_CONSULTATION_COMPLETED', { at: completedConsults[0].created_at, evidence: `${completedConsults.length} completed` });
    }

    const journey = buildOrEvaluateParticipantJourney(
      db,
      'healthcare_professional',
      hcp.id,
      hcp.name,
      enrolledAt,
      hcp.facility_affiliation || 'Nairobi Network',
      undefined,
      sat
    );

    const completionRate = consults.length > 0 ? Math.round((completedConsults.length / consults.length) * 100) : null;
    const regNum = hcp.registration_number || hcp.license_number || '';
    const regMasked = regNum ? `${regNum.slice(0, 5)}***` : 'Unverified';

    const health = computeParticipantHealthScore(db, 'healthcare_professional', hcp.id, hcp.name, journey, {
      ordersCount: consults.length,
      completedCount: completedConsults.length,
      recent30dCount: completedConsults.length,
      recent90dCount: completedConsults.length,
      verified: Boolean(hcp.is_verified),
      profileComplete: Boolean(hcp.specialty && hcp.available_hours),
      ratingAvg: hcp.rating || null,
      slaRatePct: completionRate,
      openComplaintsCount: openComplaints,
      lastActivityAt: consults[0]?.created_at || null,
      extraClinicalSummary: {
        credential_verified: Boolean(hcp.is_verified),
        registration_number_masked: regMasked,
        consultation_completion_rate_pct: completionRate,
        patient_rating: hcp.rating || null,
        note: 'Clinical Governance Quality View: Separated from patient consultation charts & chief complaints.',
      },
    });

    const owner = (db.accountManagerAssignments || []).find(
      (a) => a.participant_type === 'healthcare_professional' && a.participant_id === hcp.id
    );

    records.push({
      participant_type: 'healthcare_professional',
      participant_id: hcp.id,
      display_name: hcp.name,
      contact_email: `${hcp.id}@clinical.afyaconnect.co.ke`,
      county: hcp.facility_affiliation || 'Kenya Telehealth Network',
      status: hcp.is_verified ? 'active' : 'pending_verification',
      verification_status: hcp.is_verified ? `Verified (${regMasked})` : 'Credential Review Pending',
      joined_at: enrolledAt,
      journey,
      health,
      owner,
      metrics: {
        orders_or_tasks_count: consults.length,
        completed_count: completedConsults.length,
        revenue_or_gmv_kes: feeTotal > 0 ? feeTotal : null,
        last_activity_at: consults[0]?.created_at || null,
        open_complaints_count: openComplaints,
        marketing_opt_in: true,
      },
      privacy_notice: 'Clinical notes & patient consultations strictly separated under Clinical Governance.',
    });
  }

  storageManager.scheduleSave();
  return records;
}

export async function dispatchGrowthCommunication(params: {
  participant_type: GrowthParticipantType;
  participant_id: string;
  template_key?: string;
  channel?: GrowthCommunicationChannel;
  message_category?: 'transactional' | 'onboarding' | 'retention' | 'marketing';
  subject?: string;
  body_override?: string;
  dedup_suffix?: string;
  actor: { id: string; name: string; role: string };
}): Promise<{ log: GrowthCommunicationLog; suppressed: boolean; deduplicated: boolean }> {
  const db = ensureGrowthCollections();
  const records = syncGrowthCentreFromProductionData();
  const participant = records.find(
    (r) => r.participant_type === params.participant_type && r.participant_id === params.participant_id
  );
  if (!participant) {
    throw new Error(`Participant ${params.participant_type}:${params.participant_id} not found.`);
  }

  const template = params.template_key
    ? db.growthCommunicationTemplates!.find((t) => t.template_key === params.template_key)
    : undefined;

  const channel: GrowthCommunicationChannel = params.channel || template?.channel || 'in_app';
  const category = params.message_category || template?.message_category || 'onboarding';
  const todayStr = new Date().toISOString().slice(0, 10);
  const dedupKey = `${params.participant_type}:${params.participant_id}:${template?.template_key || 'manual'}:${channel}:${params.dedup_suffix || todayStr}`;

  const existingDedup = (db.growthCommunicationLogs || []).find((l) => l.dedup_key === dedupKey);
  if (existingDedup) {
    return { log: existingDedup, suppressed: existingDedup.delivery_status.startsWith('suppressed'), deduplicated: true };
  }

  const referral = (db.referralRecords || []).find(
    (r) => r.referrer_type === params.participant_type && r.referrer_id === params.participant_id
  );

  const rawBody = params.body_override || template?.body_template || 'AfyaConnect Growth & Success Team check-in.';
  const interpolated = rawBody
    .replace(/\{\{participant_name\}\}/g, participant.display_name)
    .replace(/\{\{county\}\}/g, participant.county || 'Kenya')
    .replace(/\{\{referral_code\}\}/g, referral?.referral_code || 'AFYAREF2026');
  const safeBody = sanitizeClinicalText(interpolated);
  const safeSubject = sanitizeClinicalText(
    (params.subject || template?.subject || 'AfyaConnect Update').replace(/\{\{participant_name\}\}/g, participant.display_name)
  );

  let recipient = participant.contact_email || participant.contact_phone_masked || participant.participant_id;
  if (params.participant_type === 'customer') {
    const u = db.users.find((x) => x.associated_patient_id === participant.participant_id || x.id === participant.participant_id);
    if (channel === 'sms' || channel === 'whatsapp') recipient = u?.phone || recipient;
    else if (channel === 'email') recipient = u?.email || recipient;
  } else if (params.participant_type === 'pharmacy') {
    const p = db.pharmacies.find((x) => x.id === participant.participant_id);
    if (channel === 'sms' || channel === 'whatsapp') recipient = p?.phone || recipient;
    else if (channel === 'email') recipient = p?.email || recipient;
  } else if (params.participant_type === 'courier') {
    const c = (db.courierProfiles || []).find((x) => x.id === participant.participant_id);
    if (channel === 'sms' || channel === 'whatsapp') recipient = c?.phone || recipient;
    else if (channel === 'email') recipient = c?.email || recipient;
  }

  const nowIso = new Date().toISOString();
  const nairobiTs = formatNairobiTimestamp(nowIso);

  // Check suppression rules:
  // 1) Opt-out / marketing consent check
  let suppressedStatus: GrowthCommunicationLog['delivery_status'] | null = null;
  let suppressionReason: string | undefined;

  if (category === 'marketing' && !participant.metrics.marketing_opt_in) {
    suppressedStatus = 'suppressed_opt_out';
    suppressionReason = 'Blocked: Participant has not granted or has withdrawn marketing_communications consent (Kenya DPA 2019).';
  }

  // 2) Unresolved complaint suppression for promotional / retention messages
  const openComplaintReason = hasOpenComplaint(db, params.participant_type, params.participant_id);
  if (!suppressedStatus && (category === 'marketing' || category === 'retention') && openComplaintReason) {
    suppressedStatus = 'suppressed_complaint';
    suppressionReason = `Suppressed due to active unresolved issue: ${openComplaintReason}`;
  }

  let deliveryStatus: GrowthCommunicationLog['delivery_status'] = suppressedStatus || 'delivered';
  let providerRef: string | undefined;

  if (!suppressedStatus) {
    try {
      const dummyConfig = db.pharmacies[0]?.communications || {
        did_number: '+254 20 790 0000',
        did_provider_id: 'RP-PLATFORM',
        voice_mode: 'shared' as const,
        voice_enabled: true,
        sms_sender: 'AFYACARE',
        sms_mode: 'shared' as const,
        sms_enabled: true,
        whatsapp_number: '+254700000111',
        whatsapp_enabled: true,
        usage: { sms_count: 0, whatsapp_count: 0, calls_count: 0, voice_minutes: 0 },
      };

      if (channel === 'sms') {
        const res = await rpDigitalProvider.sendSMS(dummyConfig as any, recipient, safeBody);
        providerRef = res.provider_id;
        deliveryStatus = 'delivered';
      } else if (channel === 'whatsapp') {
        const res = await rpDigitalProvider.sendWhatsApp(dummyConfig as any, recipient, template?.template_key || 'GROWTH_MSG', {
          participant_name: participant.display_name,
        });
        providerRef = res.provider_id;
        deliveryStatus = 'delivered';
      } else if (channel === 'telephone_task') {
        db.onboardingTasks!.unshift({
          id: `task-tel-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          task_code: `TEL-${Date.now().toString().slice(-5)}`,
          participant_type: params.participant_type,
          participant_id: params.participant_id,
          participant_name: participant.display_name,
          pharmacy_id: participant.journey?.pharmacy_id,
          title: safeSubject || `Telephone Follow-Up: ${participant.display_name}`,
          description: safeBody,
          task_type: 'telephone_checkin',
          assigned_team: participant.journey?.assigned_owner_team || defaultOwnerTeamForType(params.participant_type),
          priority: 'medium',
          status: 'open',
          due_at: new Date(Date.now() + 24 * 3600000).toISOString(),
          created_by_id: params.actor.id,
          created_by_name: params.actor.name,
          created_at: nowIso,
          updated_at: nowIso,
          deleted_at: null,
        });
        providerRef = 'TELEPHONE-TASK-CREATED';
        deliveryStatus = 'queued';
      } else if (channel === 'in_app') {
        if (params.participant_type === 'customer') {
          db.customerNotifications = db.customerNotifications || [];
          db.customerNotifications.unshift({
            id: `cnotif-g-${Date.now()}`,
            customer_id: params.participant_id,
            category: 'account',
            type: 'info',
            title: safeSubject,
            message: safeBody,
            created_at: nowIso,
            is_read: false,
          });
        } else if (params.participant_type === 'courier') {
          db.courierNotifications = db.courierNotifications || [];
          db.courierNotifications.unshift({
            id: `crnotif-g-${Date.now()}`,
            courier_id: params.participant_id,
            title: safeSubject,
            message: safeBody,
            type: 'system',
            created_at: nowIso,
            is_read: false,
          });
        } else {
          db.inAppNotifications = db.inAppNotifications || [];
          db.inAppNotifications.unshift({
            id: `notif-g-${Date.now()}`,
            recipient_role: 'admin',
            pharmacy_id: params.participant_id,
            category: 'info',
            title: safeSubject,
            message: safeBody,
            timestamp: nowIso,
            read: false,
          });
        }
        providerRef = `INAPP-${Date.now()}`;
        deliveryStatus = 'delivered';
      } else {
        providerRef = `EMAIL-${Date.now()}`;
        deliveryStatus = 'sent';
      }
    } catch (err: any) {
      deliveryStatus = 'failed';
      suppressionReason = err?.message || 'Gateway delivery failed';
    }
  }

  const log: GrowthCommunicationLog = {
    id: `gcomm-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    dedup_key: dedupKey,
    template_id: template?.id,
    template_key: template?.template_key,
    participant_type: params.participant_type,
    participant_id: params.participant_id,
    participant_name: participant.display_name,
    channel,
    message_category: category,
    recipient,
    rendered_subject: safeSubject,
    rendered_body: safeBody,
    delivery_status: deliveryStatus,
    suppression_reason: suppressionReason,
    retry_count: 0,
    provider_ref: providerRef,
    timezone: 'Africa/Nairobi',
    dispatched_at_nairobi: nairobiTs,
    dispatched_by_id: params.actor.id,
    dispatched_by_name: params.actor.name,
    created_at: nowIso,
    updated_at: nowIso,
  };

  db.growthCommunicationLogs!.unshift(log);
  appendGrowthAudit(
    params.actor,
    'GROWTH_COMMUNICATION_DISPATCHED',
    suppressedStatus ? 'low' : 'info',
    `[${channel.toUpperCase()}] ${deliveryStatus} to ${participant.display_name} (${params.participant_type}:${params.participant_id}) · category=${category}${suppressionReason ? ` · ${suppressionReason}` : ''}`
  );
  storageManager.scheduleSave();

  return { log, suppressed: Boolean(suppressedStatus), deduplicated: false };
}

export async function recordGrowthLifecycleEvent(params: {
  event_key: string;
  participant_type: GrowthParticipantType;
  participant_id: string;
  event_type: string;
  source_system: string;
  source_record_id?: string;
  metadata?: Record<string, any>;
  actor?: { id: string; name: string; role: string };
}): Promise<{ event: JourneyEvent; duplicate: boolean; journey?: ParticipantJourney }> {
  const db = ensureGrowthCollections();
  const existing = db.journeyEvents!.find((e) => e.event_key === params.event_key);
  if (existing) {
    const pj = db.participantJourneys!.find(
      (j) => j.participant_type === params.participant_type && j.participant_id === params.participant_id
    );
    return { event: existing, duplicate: true, journey: pj };
  }

  // Sync first so participant exists
  syncGrowthCentreFromProductionData();
  const nowIso = new Date().toISOString();

  const matchingMilestone = (db.journeyMilestones || []).find(
    (m) => m.participant_type === params.participant_type && m.trigger_event_type === params.event_type && m.is_active
  );

  const journey = (db.participantJourneys || []).find(
    (j) => j.participant_type === params.participant_type && j.participant_id === params.participant_id && !j.deleted_at
  );

  if (journey && matchingMilestone && journey.journey_status !== 'paused' && journey.journey_status !== 'excluded') {
    const prevState = journey.milestone_states[matchingMilestone.stage_key];
    journey.milestone_states[matchingMilestone.stage_key] = {
      stage_key: matchingMilestone.stage_key,
      stage_order: matchingMilestone.stage_order,
      title: matchingMilestone.title,
      status: 'completed',
      due_at: prevState?.due_at || addDaysIso(journey.enrolled_at, matchingMilestone.target_day),
      completed_at: nowIso,
      evidence_ref: params.source_record_id || params.event_key,
      completed_by: params.actor?.name || params.source_system,
    };
    journey.last_event_at = nowIso;
    if (matchingMilestone.is_activation_milestone) {
      journey.is_activated = true;
      journey.activated_at = journey.activated_at || nowIso;

      // Advance matching referral record to activated / reward_eligible
      for (const ref of db.referralRecords || []) {
        if (
          ref.referred_participant_id === params.participant_id ||
          (ref.referred_type === params.participant_type && ref.referred_name === journey.participant_name)
        ) {
          if (ref.status === 'invited' || ref.status === 'registered') {
            ref.status = 'reward_eligible';
            ref.activated_at = nowIso;
            ref.updated_at = nowIso;
          }
        }
      }
    }
  }

  const evt: JourneyEvent = {
    id: `jevt-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    event_key: params.event_key,
    participant_type: params.participant_type,
    participant_id: params.participant_id,
    journey_id: journey?.journey_id,
    event_type: params.event_type,
    source_system: params.source_system,
    source_record_id: params.source_record_id,
    milestone_key_matched: matchingMilestone?.stage_key,
    metadata: sanitizeMetadataForCommercialCrm(params.metadata),
    occurred_at: nowIso,
    processed_at: nowIso,
  };
  db.journeyEvents!.unshift(evt);

  // Recompute counts & health score
  syncGrowthCentreFromProductionData();

  // Trigger automated communication if milestone specifies a default template
  if (matchingMilestone?.default_template_key && journey && journey.journey_status !== 'paused') {
    dispatchGrowthCommunication({
      participant_type: params.participant_type,
      participant_id: params.participant_id,
      template_key: matchingMilestone.default_template_key,
      dedup_suffix: `milestone:${matchingMilestone.stage_key}`,
      actor: params.actor || { id: 'system-growth-engine', name: 'Growth Automation', role: 'superadmin' },
    }).catch(() => {});
  }

  storageManager.scheduleSave();
  return { event: evt, duplicate: false, journey };
}

export function calculateCommercialKpis(windowDays: 7 | 30 | 60 | 90 = 30): CommercialKpiSnapshot {
  const db = ensureGrowthCollections();
  const participants = syncGrowthCentreFromProductionData();
  const nowMs = Date.now();
  const cutoffMs = nowMs - windowDays * 86400000;
  const inWindow = (iso?: string) => {
    if (!iso) return false;
    const t = new Date(iso).getTime();
    return !Number.isNaN(t) && t >= cutoffMs;
  };
  const nowIso = new Date().toISOString();

  const customers = participants.filter((p) => p.participant_type === 'customer');
  const pharmacies = participants.filter((p) => p.participant_type === 'pharmacy');
  const couriers = participants.filter((p) => p.participant_type === 'courier');
  const hcps = participants.filter((p) => p.participant_type === 'healthcare_professional');

  const custInWin = customers.filter((c) => inWindow(c.joined_at));
  const custActivatedInWin = custInWin.filter((c) => c.journey?.is_activated);
  const custRepeat = customers.filter((c) => c.metrics.completed_count >= 2);
  const custRetained30 = customers.filter((c) => c.journey?.milestone_states?.CUST_DAY30_RETENTION?.status === 'completed');
  const custRetained90 = customers.filter((c) => c.journey?.milestone_states?.CUST_DAY90_MILESTONE?.status === 'completed');

  const pharmApproved = pharmacies.filter((p) => p.status === 'active');
  const pharmActivated = pharmacies.filter((p) => p.journey?.is_activated);
  const allOrders = [
    ...(db.customerOrders || []).filter((o) => inWindow(o.created_at)),
    ...(db.prescriptionTickets || []).filter((t) => inWindow(t.created_at)),
  ];
  const paidTicketStatuses = ['PAID', 'PROCESSING', 'READY FOR COLLECTION', 'OUT FOR DELIVERY', 'COMPLETED'];
  const paidCustomerRevenue =
    (db.customerOrders || [])
      .filter((o) => o.payment_status === 'paid' && inWindow(o.created_at))
      .reduce((s, o) => s + Number(o.total_kes || o.total_amount || 0), 0) +
    (db.prescriptionTickets || [])
      .filter((t) => (paidTicketStatuses.includes(t.status) || (t as any).payment_status === 'paid') && inWindow(t.created_at))
      .reduce((s, t) => s + Number(t.quotation?.grand_total_kes || 0), 0);

  const subRevenue = (db.paymentTransactions || [])
    .filter((tx) => tx.payment_status === 'SUCCEEDED' && inWindow(tx.verified_at || tx.created_at))
    .reduce((s, tx) => s + Number(tx.amount || 0), 0);
  const consultRevenue = (db.customerConsultations || [])
    .filter((c) => c.payment_status === 'paid' && inWindow(c.created_at))
    .reduce((s, c) => s + Number(c.fee_kes || c.fee_amount || 0), 0);

  const deliveryTasksWin = (db.deliveryTasks || []).filter((d) => inWindow(d.accepted_at || d.scheduled_date || d.delivered_at));
  const deliveredWin = deliveryTasksWin.filter((d) => d.status === 'delivered');

  const consultsWin = (db.customerConsultations || []).filter((c) => inWindow(c.created_at));
  const consultsCompletedWin = consultsWin.filter((c) => c.status === 'completed');

  const mkMetric = (
    kpi_key: string,
    domain: CommercialKpiMetric['domain'],
    label: string,
    unit: CommercialKpiMetric['unit'],
    numerator: number | null,
    denominator: number | null,
    computedValue: number | null,
    formula_definition: string,
    source_tables: string[]
  ): CommercialKpiMetric => {
    let value_display = 'Not Available';
    if (computedValue !== null && !Number.isNaN(computedValue)) {
      if (unit === 'percent') value_display = `${Math.round(computedValue * 10) / 10}%`;
      else if (unit === 'kes') value_display = `KES ${Math.round(computedValue).toLocaleString('en-KE')}`;
      else if (unit === 'hours') value_display = `${Math.round(computedValue * 10) / 10} hrs`;
      else if (unit === 'days') value_display = `${Math.round(computedValue * 10) / 10} days`;
      else if (unit === 'rating') value_display = `${(Math.round(computedValue * 100) / 100).toFixed(2)} / 5`;
      else value_display = `${Math.round(computedValue).toLocaleString('en-KE')}`;
    }
    return {
      kpi_key,
      domain,
      label,
      window_days: windowDays,
      value: computedValue,
      value_display,
      unit,
      numerator,
      denominator,
      formula_definition,
      source_tables,
      calculated_at: nowIso,
    };
  };

  // Average time to activation (customers)
  const activatedTimes = customers
    .filter((c) => c.journey?.is_activated && c.journey.activated_at)
    .map((c) => Math.max(0, (new Date(c.journey!.activated_at!).getTime() - new Date(c.joined_at).getTime()) / 3600000));
  const avgCustActivationHrs =
    activatedTimes.length > 0 ? activatedTimes.reduce((a, b) => a + b, 0) / activatedTimes.length : null;

  const custNpsEntries = (db.participantFeedback || []).filter(
    (f) => f.participant_type === 'customer' && typeof f.nps_score_0_to_10 === 'number'
  );
  const custNps =
    custNpsEntries.length > 0
      ? ((custNpsEntries.filter((e) => (e.nps_score_0_to_10 || 0) >= 9).length -
          custNpsEntries.filter((e) => (e.nps_score_0_to_10 || 0) <= 6).length) /
          custNpsEntries.length) *
        100
      : null;

  const pharmPaidInvoices = (db.invoices || []).filter((inv) => inv.status === 'PAID' && inWindow(inv.paid_at || inv.created_at));
  const refundsTotalKes = (db.refundTransactions || [])
    .filter((r) => r.status === 'COMPLETED' && inWindow(r.completed_at || r.created_at))
    .reduce((s, r) => s + Number(r.refund_amount_kes || 0), 0);

  const courierRatings = couriers.map((c) => (db.courierProfiles || []).find((cp) => cp.id === c.participant_id)?.avg_rating).filter(Boolean) as number[];
  const hcpRatings = (db.healthcareProfessionals || []).filter((h) => (h.reviews_count || 0) > 0).map((h) => h.rating);

  const metrics: CommercialKpiMetric[] = [
    // Customers
    mkMetric('cust_total_registered', 'customers', 'New Customer Registrations', 'count', custInWin.length, null, custInWin.length, 'Count of customer accounts registered within window.', ['users', 'customer_profiles']),
    mkMetric('cust_activation_rate', 'customers', 'Customer Activation Rate (True Fulfillment)', 'percent', custActivatedInWin.length, custInWin.length, custInWin.length > 0 ? (custActivatedInWin.length / custInWin.length) * 100 : null, 'Activated customers (1st completed order/consultation) / Registered customers in window.', ['participant_journeys', 'customer_orders', 'prescription_tickets']),
    mkMetric('cust_time_to_activation', 'customers', 'Avg Time to First Activation', 'hours', activatedTimes.length, activatedTimes.length, avgCustActivationHrs, 'Mean hours between registration and 1st completed fulfillment.', ['participant_journeys']),
    mkMetric('cust_repeat_rate', 'customers', 'Repeat Customer Rate', 'percent', custRepeat.length, customers.length, customers.length > 0 ? (custRepeat.length / customers.length) * 100 : null, 'Customers with >= 2 completed orders or consultations / Total customers.', ['customer_orders', 'prescription_tickets', 'customer_consultations']),
    mkMetric('cust_d30_retention', 'customers', 'Day 30 Cohort Retention', 'percent', custRetained30.length, customers.filter((c) => (c.journey?.current_day || 0) >= 30).length, customers.filter((c) => (c.journey?.current_day || 0) >= 30).length > 0 ? (custRetained30.length / customers.filter((c) => (c.journey?.current_day || 0) >= 30).length) * 100 : null, 'Day-30 retained customers / Eligible Day 30+ cohort.', ['participant_journeys']),
    mkMetric('cust_d90_retention', 'customers', 'Day 90 Cohort Retention', 'percent', custRetained90.length, customers.filter((c) => (c.journey?.current_day || 0) >= 90).length, customers.filter((c) => (c.journey?.current_day || 0) >= 90).length > 0 ? (custRetained90.length / customers.filter((c) => (c.journey?.current_day || 0) >= 90).length) * 100 : null, 'Day-90 graduated customers / Eligible Day 90+ cohort.', ['participant_journeys']),
    mkMetric('cust_nps', 'customers', 'Customer Net Promoter Score (NPS)', 'count', custNpsEntries.length, custNpsEntries.length, custNps, '% Promoters (9-10) minus % Detractors (0-6) from real feedback submissions.', ['participant_feedback']),

    // Pharmacies
    mkMetric('pharm_total_registered', 'pharmacies', 'Registered Pharmacy Merchants', 'count', pharmacies.length, null, pharmacies.length, 'Total registered pharmacy facilities in production directory.', ['pharmacies']),
    mkMetric('pharm_approval_rate', 'pharmacies', 'Compliance Approved & Live Rate', 'percent', pharmApproved.length, pharmacies.length, pharmacies.length > 0 ? (pharmApproved.length / pharmacies.length) * 100 : null, 'Active approved pharmacies / Registered pharmacies.', ['pharmacies', 'pharmacy_compliance_profiles']),
    mkMetric('pharm_activation_rate', 'pharmacies', 'Merchant Activation Rate (1st Order Fulfilled)', 'percent', pharmActivated.length, pharmacies.length, pharmacies.length > 0 ? (pharmActivated.length / pharmacies.length) * 100 : null, 'Verified pharmacies with >= 1 fulfilled order / Registered pharmacies.', ['participant_journeys', 'customer_orders', 'prescription_tickets']),
    mkMetric('pharm_active_merchants', 'pharmacies', 'Active Order-Fulfilling Pharmacies', 'count', pharmacies.filter((p) => p.metrics.completed_count > 0).length, null, pharmacies.filter((p) => p.metrics.completed_count > 0).length, 'Pharmacies with >= 1 completed fulfillment.', ['pharmacies', 'customer_orders', 'prescription_tickets', 'pos_sales']),
    mkMetric('pharm_avg_gmv', 'pharmacies', 'Avg GMV per Active Pharmacy', 'kes', pharmacies.filter((p) => (p.metrics.revenue_or_gmv_kes || 0) > 0).length, pharmacies.filter((p) => (p.metrics.revenue_or_gmv_kes || 0) > 0).length, pharmacies.filter((p) => (p.metrics.revenue_or_gmv_kes || 0) > 0).length > 0 ? pharmacies.reduce((s, p) => s + (p.metrics.revenue_or_gmv_kes || 0), 0) / pharmacies.filter((p) => (p.metrics.revenue_or_gmv_kes || 0) > 0).length : null, 'Total paid merchant GMV / Active GMV-generating pharmacies.', ['customer_orders', 'prescription_tickets', 'pos_sales']),

    // Couriers
    mkMetric('cour_active_fleet', 'couriers', 'Active Cleared Couriers', 'count', couriers.filter((c) => c.status === 'active').length, null, couriers.filter((c) => c.status === 'active').length, 'Couriers cleared & active in fleet directory.', ['courier_profiles']),
    mkMetric('cour_activation_rate', 'couriers', 'Courier Activation Rate (1st Verified POD)', 'percent', couriers.filter((c) => c.journey?.is_activated).length, couriers.length, couriers.length > 0 ? (couriers.filter((c) => c.journey?.is_activated).length / couriers.length) * 100 : null, 'Couriers completing >= 1 verified delivery / Registered couriers.', ['participant_journeys', 'delivery_proofs']),
    mkMetric('cour_completion_rate', 'couriers', 'Delivery Completion Rate', 'percent', deliveredWin.length, deliveryTasksWin.length, deliveryTasksWin.length > 0 ? (deliveredWin.length / deliveryTasksWin.length) * 100 : null, 'Delivered tasks / Total dispatch tasks in window.', ['delivery_tasks']),
    mkMetric('cour_avg_rating', 'couriers', 'Courier Average Customer Rating', 'rating', courierRatings.length, courierRatings.length, courierRatings.length > 0 ? courierRatings.reduce((a, b) => a + b, 0) / courierRatings.length : null, 'Mean rating across rated couriers.', ['courier_profiles']),
    mkMetric('cour_incident_count', 'couriers', 'Open Delivery Liability Incidents', 'count', (db.deliveryIncidents || []).filter((i) => !['RESOLVED', 'CLOSED'].includes(i.status)).length, null, (db.deliveryIncidents || []).filter((i) => !['RESOLVED', 'CLOSED'].includes(i.status)).length, 'Open unresolved delivery incidents.', ['delivery_incidents']),

    // Healthcare Professionals
    mkMetric('hcp_verified_total', 'healthcare_professionals', 'Verified Healthcare Professionals', 'count', hcps.filter((h) => h.status === 'active').length, null, hcps.filter((h) => h.status === 'active').length, 'Practitioners with verified regulatory board credentials.', ['healthcare_professionals']),
    mkMetric('hcp_activation_rate', 'healthcare_professionals', 'Clinician Activation Rate (1st Consult)', 'percent', hcps.filter((h) => h.journey?.is_activated).length, hcps.length, hcps.length > 0 ? (hcps.filter((h) => h.journey?.is_activated).length / hcps.length) * 100 : null, 'Verified clinicians completing >= 1 consultation / Listed clinicians.', ['participant_journeys', 'customer_consultations']),
    mkMetric('hcp_consult_completion', 'healthcare_professionals', 'Consultation Completion Rate', 'percent', consultsCompletedWin.length, consultsWin.length, consultsWin.length > 0 ? (consultsCompletedWin.length / consultsWin.length) * 100 : null, 'Completed tele-consultations / Booked consultations in window.', ['customer_consultations']),
    mkMetric('hcp_avg_rating', 'healthcare_professionals', 'Practitioner Mean Patient Rating', 'rating', hcpRatings.length, hcpRatings.length, hcpRatings.length > 0 ? hcpRatings.reduce((a, b) => a + b, 0) / hcpRatings.length : null, 'Mean rating across verified practitioners with reviews.', ['healthcare_professionals']),

    // Financial & Commercial
    mkMetric('fin_gmv_orders', 'financial', `Total Paid Order GMV (${windowDays}d)`, 'kes', allOrders.length, null, paidCustomerRevenue > 0 || allOrders.length > 0 ? paidCustomerRevenue : null, 'Sum of paid customer OTC orders & prescription tickets in window.', ['customer_orders', 'prescription_tickets']),
    mkMetric('fin_sub_mrr', 'financial', `Subscription & SaaS Revenue (${windowDays}d)`, 'kes', pharmPaidInvoices.length, null, subRevenue > 0 || pharmPaidInvoices.length > 0 ? subRevenue : null, 'Sum of paid pharmacy SaaS subscription transactions in window.', ['payment_transactions', 'invoices']),
    mkMetric('fin_consult_fees', 'financial', `Telehealth Consultation Fees (${windowDays}d)`, 'kes', consultsWin.length, null, consultRevenue > 0 || consultsWin.length > 0 ? consultRevenue : null, 'Sum of paid consultation bookings in window.', ['customer_consultations']),
    mkMetric('fin_refunds_total', 'financial', `Completed Refunds (${windowDays}d)`, 'kes', (db.refundTransactions || []).length, null, (db.refundTransactions || []).length > 0 ? refundsTotalKes : null, 'Total KES refunded via approved return workflows in window.', ['refund_transactions']),
  ];

  const snapshot: CommercialKpiSnapshot = {
    id: `kpi-snap-${windowDays}d-${Date.now()}`,
    window_days: windowDays,
    metrics,
    generated_at: nowIso,
    generated_by_id: 'growth-engine',
    generated_by_name: 'Commercial KPI Aggregator',
  };

  return snapshot;
}

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = sanitizeClinicalText(String(val));
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\n');
}

export function generateGrowthCsvReport(
  reportKey: string,
  filters?: { county?: string; owner_team?: string; participant_type?: string }
): { filename: string; csv: string; row_count: number; report_title: string } {
  const db = ensureGrowthCollections();
  const participants = syncGrowthCentreFromProductionData();
  const meta = GROWTH_EXPORT_REPORT_CATALOG.find((r) => r.report_key === reportKey);
  if (!meta) {
    throw new Error(`Unknown Growth report key: ${reportKey}`);
  }

  const filterParticipants = (type?: GrowthParticipantType) =>
    participants.filter((p) => {
      if (type && p.participant_type !== type) return false;
      if (filters?.participant_type && p.participant_type !== filters.participant_type) return false;
      if (filters?.county && !p.county.toLowerCase().includes(filters.county.toLowerCase())) return false;
      if (filters?.owner_team && p.journey?.assigned_owner_team !== filters.owner_team) return false;
      return true;
    });

  let headers: string[] = [];
  let rows: Array<Array<unknown>> = [];

  switch (reportKey) {
    case 'customer_onboarding_funnel':
    case 'pharmacy_onboarding_funnel':
    case 'courier_onboarding_funnel':
    case 'hcp_onboarding_funnel': {
      const pType: GrowthParticipantType =
        reportKey === 'customer_onboarding_funnel'
          ? 'customer'
          : reportKey === 'pharmacy_onboarding_funnel'
          ? 'pharmacy'
          : reportKey === 'courier_onboarding_funnel'
          ? 'courier'
          : 'healthcare_professional';
      const list = filterParticipants(pType);
      headers = ['Participant ID', 'Name', 'County', 'Cohort Month', 'Journey Status', 'Current Day', 'Current Stage', 'Milestones Completed', 'Overdue Milestones', 'Activated', 'Activated At', 'Owner Team'];
      rows = list.map((p) => [
        p.participant_id,
        p.display_name,
        p.county,
        p.journey?.cohort_month || '',
        p.journey?.journey_status || '',
        p.journey?.current_day ?? 0,
        p.journey?.current_stage_key || '',
        `${p.journey?.completed_milestones_count ?? 0}/${p.journey?.total_milestones_count ?? 0}`,
        p.journey?.overdue_milestones_count ?? 0,
        p.journey?.is_activated ? 'Yes' : 'No',
        p.journey?.activated_at || '',
        p.journey?.assigned_owner_team || '',
      ]);
      break;
    }

    case '90_day_cohort_retention': {
      const cohorts = new Map<string, { total: number; activated: number; d30: number; d60: number; d90: number; atRisk: number }>();
      for (const p of filterParticipants()) {
        const key = `${p.participant_type} | ${p.journey?.cohort_month || 'Unknown'}`;
        const cur = cohorts.get(key) || { total: 0, activated: 0, d30: 0, d60: 0, d90: 0, atRisk: 0 };
        cur.total += 1;
        if (p.journey?.is_activated) cur.activated += 1;
        if (p.journey?.journey_status === 'at_risk') cur.atRisk += 1;
        const ms = p.journey?.milestone_states || {};
        if (Object.values(ms).some((s) => s.stage_key.includes('DAY30') && s.status === 'completed')) cur.d30 += 1;
        if (Object.values(ms).some((s) => s.stage_key.includes('DAY60') && s.status === 'completed')) cur.d60 += 1;
        if (Object.values(ms).some((s) => s.stage_key.includes('DAY90') && s.status === 'completed')) cur.d90 += 1;
        cohorts.set(key, cur);
      }
      headers = ['Segment & Cohort Month', 'Enrolled', 'Activated', 'Day 30 Retained', 'Day 60 Retained', 'Day 90 Graduated', 'At Risk'];
      rows = Array.from(cohorts.entries()).map(([k, v]) => [k, v.total, v.activated, v.d30, v.d60, v.d90, v.atRisk]);
      break;
    }

    case 'participant_health_score':
    case 'at_risk_accounts': {
      const onlyRisk = reportKey === 'at_risk_accounts';
      const list = filterParticipants().filter((p) =>
        onlyRisk ? p.health?.band === 'Watch' || p.health?.band === 'At Risk' || p.health?.band === 'Critical' : true
      );
      headers = ['Participant Type', 'Participant ID', 'Name', 'Health Score', 'Band', 'Delta', 'Missing Dimensions', 'Risk Flags', 'Recommended Actions', 'Owner Team'];
      rows = list.map((p) => [
        p.participant_type,
        p.participant_id,
        p.display_name,
        p.health?.score ?? 'Not Available',
        p.health?.band || 'Not Available',
        p.health?.score_delta ?? 0,
        (p.health?.missing_dimensions || []).join('; '),
        (p.health?.risk_flags || []).join('; '),
        (p.health?.recommended_actions || []).join('; '),
        p.health?.assigned_owner_team || '',
      ]);
      break;
    }

    case 'overdue_onboarding_tasks': {
      const list = (db.onboardingTasks || []).filter((t) => !t.deleted_at && t.status !== 'completed' && t.status !== 'cancelled');
      headers = ['Task Code', 'Participant Type', 'Participant', 'Title', 'Type', 'Assigned Team', 'Priority', 'Status', 'Due At'];
      rows = list.map((t) => [t.task_code, t.participant_type, t.participant_name, t.title, t.task_type, t.assigned_team, t.priority, t.status, t.due_at]);
      break;
    }

    case 'communication_delivery_log': {
      headers = ['Log ID', 'Participant Type', 'Participant', 'Channel', 'Category', 'Template Key', 'Status', 'Suppression Reason', 'Retries', 'Dispatched At (EAT)'];
      rows = (db.growthCommunicationLogs || []).map((l) => [
        l.id,
        l.participant_type,
        l.participant_name,
        l.channel,
        l.message_category,
        l.template_key || 'manual',
        l.delivery_status,
        l.suppression_reason || '',
        l.retry_count,
        l.dispatched_at_nairobi,
      ]);
      break;
    }

    case 'pharmacy_commercial_performance': {
      const list = filterParticipants('pharmacy');
      headers = ['Pharmacy ID', 'Pharmacy Name', 'County', 'Verification Status', 'Total Orders/Tickets', 'Completed Orders', 'Paid GMV (KES)', 'Health Score', 'Open Complaints'];
      rows = list.map((p) => [
        p.participant_id,
        p.display_name,
        p.county,
        p.verification_status,
        p.metrics.orders_or_tasks_count,
        p.metrics.completed_count,
        p.metrics.revenue_or_gmv_kes ?? 'Not Available',
        p.health?.score ?? 'Not Available',
        p.metrics.open_complaints_count,
      ]);
      break;
    }

    case 'courier_performance_sla': {
      const list = filterParticipants('courier');
      headers = ['Courier ID', 'Name', 'Operating Area', 'Status', 'Assigned Tasks', 'Completed PODs', 'Net Earnings (KES)', 'Open Incidents', 'Health Score'];
      rows = list.map((p) => [
        p.participant_id,
        p.display_name,
        p.county,
        p.status,
        p.metrics.orders_or_tasks_count,
        p.metrics.completed_count,
        p.metrics.revenue_or_gmv_kes ?? 'Not Available',
        p.metrics.open_complaints_count,
        p.health?.score ?? 'Not Available',
      ]);
      break;
    }

    case 'hcp_utilization': {
      const list = filterParticipants('healthcare_professional');
      headers = ['Practitioner ID', 'Name', 'Affiliation', 'Credential Status', 'Bookings', 'Completed Consults', 'Fee Volume (KES)', 'Patient Rating'];
      rows = list.map((p) => [
        p.participant_id,
        p.display_name,
        p.county,
        p.verification_status,
        p.metrics.orders_or_tasks_count,
        p.metrics.completed_count,
        p.metrics.revenue_or_gmv_kes ?? 'Not Available',
        p.health?.clinical_compliance_summary?.patient_rating ?? 'Not Available',
      ]);
      break;
    }

    case 'customer_feedback_complaints': {
      headers = ['Feedback Code', 'Participant Type', 'Participant', 'Type', 'Rating (1-5)', 'NPS (0-10)', 'Category', 'Status', 'Promos Suppressed', 'Created At'];
      rows = (db.participantFeedback || []).map((f) => [
        f.feedback_code,
        f.participant_type,
        f.participant_name,
        f.feedback_type,
        f.rating_1_to_5 ?? '',
        f.nps_score_0_to_10 ?? '',
        f.category,
        f.status,
        f.suppress_promos ? 'Yes' : 'No',
        f.created_at,
      ]);
      break;
    }

    case 'referral_performance': {
      headers = ['Referral Code', 'Referrer Type', 'Referrer', 'Referred Type', 'Referred Name', 'Status', 'Reward Type', 'Reward (KES)', 'Invited At', 'Activated At'];
      rows = (db.referralRecords || []).map((r) => [
        r.referral_code,
        r.referrer_type,
        r.referrer_name,
        r.referred_type,
        r.referred_name,
        r.status,
        r.reward_type || '',
        r.reward_amount_kes ?? '',
        r.invited_at,
        r.activated_at || '',
      ]);
      break;
    }

    case 'revenue_commercial_summary': {
      const snap = calculateCommercialKpis(90);
      headers = ['Domain', 'KPI Key', 'Metric Label', 'Window (Days)', 'Value', 'Numerator', 'Denominator', 'Formula', 'Source Tables'];
      rows = snap.metrics.map((m) => [
        m.domain,
        m.kpi_key,
        m.label,
        m.window_days,
        m.value_display,
        m.numerator ?? 'N/A',
        m.denominator ?? 'N/A',
        m.formula_definition,
        m.source_tables.join(' + '),
      ]);
      break;
    }
  }

  return {
    filename: `afyaconnect_${reportKey}_${new Date().toISOString().slice(0, 10)}.csv`,
    csv: toCsv(headers, rows),
    row_count: rows.length,
    report_title: meta.title,
  };
}
