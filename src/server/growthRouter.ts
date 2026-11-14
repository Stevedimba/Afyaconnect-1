import express, { Request, Response } from 'express';
import {
  GrowthCommunicationChannel,
  GrowthOwnerTeam,
  GrowthParticipantType,
  OnboardingTask,
  ParticipantFeedback,
  ReferralRecord,
  UserSession,
} from '../types/index.ts';
import { GROWTH_EXPORT_REPORT_CATALOG } from '../data/defaultGrowthConfig.ts';
import { storageManager } from './storage.ts';
import {
  appendGrowthAudit,
  calculateCommercialKpis,
  dispatchGrowthCommunication,
  ensureGrowthCollections,
  generateGrowthCsvReport,
  recordGrowthLifecycleEvent,
  sanitizeClinicalText,
  syncGrowthCentreFromProductionData,
} from './growthEngine.ts';

export const growthRouter = express.Router();

interface AuthedReq extends Request {
  user?: UserSession;
}

const VALID_TYPES: GrowthParticipantType[] = [
  'customer',
  'pharmacy',
  'courier',
  'healthcare_professional',
];

const VALID_OWNER_TEAMS: GrowthOwnerTeam[] = [
  'SuperAdmin',
  'Business Development',
  'Customer Success',
  'Pharmacy Operations',
  'Logistics Operations',
  'Clinical Governance',
  'Finance',
];

function resolveAuthenticatedUser(req: AuthedReq): UserSession | undefined {
  if (req.user) return req.user;
  const db = ensureGrowthCollections();
  const authHeader = req.headers['authorization'] as string | undefined;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7).trim();
    const tokenUser = db.users.find((u) => token.includes(u.id) || (u as any).session_token === token);
    if (tokenUser) return tokenUser;
  }
  const reqUserId = req.headers['x-user-id'] as string | undefined;
  if (reqUserId) {
    return db.users.find((u) => u.id === reqUserId);
  }
  return undefined;
}

function requireSuperAdmin(req: AuthedReq, res: Response): UserSession | null {
  const user = resolveAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required to access AfyaConnect Growth & Success Centre.' });
    return null;
  }
  if (user.role !== 'superadmin') {
    appendGrowthAudit(
      { id: user.id, name: user.name, role: user.role },
      'GROWTH_RBAC_DENIED',
      'high',
      `Blocked unauthorized ${user.role} attempt to access ${req.method} ${req.originalUrl}`
    );
    res.status(403).json({
      error: 'Forbidden: AfyaConnect Growth & Success Centre is strictly restricted to authorized SuperAdmin operators.',
    });
    return null;
  }
  return user;
}

// ====================================================
// 1. EXECUTIVE OVERVIEW & SYNC
// ====================================================

growthRouter.get('/api/growth/overview', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;

  const rawWin = Number(req.query.window_days || 30);
  const windowDays: 7 | 30 | 60 | 90 =
    rawWin === 7 || rawWin === 60 || rawWin === 90 ? rawWin : 30;

  const participants = syncGrowthCentreFromProductionData();
  const db = ensureGrowthCollections();
  const kpiSnapshot = calculateCommercialKpis(windowDays);

  const byType = {
    customer: participants.filter((p) => p.participant_type === 'customer'),
    pharmacy: participants.filter((p) => p.participant_type === 'pharmacy'),
    courier: participants.filter((p) => p.participant_type === 'courier'),
    healthcare_professional: participants.filter((p) => p.participant_type === 'healthcare_professional'),
  };

  const healthBreakdown = {
    Healthy: participants.filter((p) => p.health?.band === 'Healthy').length,
    Watch: participants.filter((p) => p.health?.band === 'Watch').length,
    'At Risk': participants.filter((p) => p.health?.band === 'At Risk').length,
    Critical: participants.filter((p) => p.health?.band === 'Critical').length,
  };

  const openTasks = (db.onboardingTasks || []).filter(
    (t) => !t.deleted_at && (t.status === 'open' || t.status === 'in_progress' || t.status === 'escalated')
  );
  const overdueTasks = openTasks.filter((t) => new Date(t.due_at).getTime() < Date.now());
  const openComplaints = (db.participantFeedback || []).filter(
    (f) => f.feedback_type === 'complaint' && f.status !== 'resolved'
  );

  res.json({
    window_days: windowDays,
    kpi_snapshot: kpiSnapshot,
    summary_counts: {
      total_participants: participants.length,
      customers_count: byType.customer.length,
      pharmacies_count: byType.pharmacy.length,
      couriers_count: byType.courier.length,
      hcp_count: byType.healthcare_professional.length,
      activated_total: participants.filter((p) => p.journey?.is_activated).length,
      at_risk_total: healthBreakdown['At Risk'] + healthBreakdown.Critical + healthBreakdown.Watch,
      open_tasks_count: openTasks.length,
      overdue_tasks_count: overdueTasks.length,
      open_complaints_count: openComplaints.length,
      active_referrals_count: (db.referralRecords || []).filter((r) => r.status !== 'cancelled').length,
      communications_sent_count: (db.growthCommunicationLogs || []).filter((l) => !l.delivery_status.startsWith('suppressed')).length,
    },
    health_breakdown: healthBreakdown,
    privacy_banner: 'Zero clinical records, prescriptions, diagnoses, or patient consultation notes are exposed in Growth & Success Centre.',
  });
});

growthRouter.post('/api/growth/sync', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const participants = syncGrowthCentreFromProductionData();
  storageManager.saveImmediate();
  appendGrowthAudit(admin, 'GROWTH_MANUAL_SYNC', 'info', `Synchronized ${participants.length} unified participant CRM records.`);
  res.json({ success: true, synced_count: participants.length });
});

// ====================================================
// 2. UNIFIED PARTICIPANT CRM & 360 COMMERCIAL VIEW
// ====================================================

growthRouter.get('/api/growth/participants', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;

  const { type, status, health_band, county, owner_team, cohort, search } = req.query as Record<string, string>;
  let records = syncGrowthCentreFromProductionData();

  if (type && VALID_TYPES.includes(type as GrowthParticipantType)) {
    records = records.filter((r) => r.participant_type === type);
  }
  if (status) {
    records = records.filter((r) => r.journey?.journey_status === status || r.status === status);
  }
  if (health_band) {
    records = records.filter((r) => r.health?.band === health_band);
  }
  if (county) {
    const q = county.toLowerCase();
    records = records.filter((r) => r.county.toLowerCase().includes(q));
  }
  if (owner_team) {
    records = records.filter((r) => r.journey?.assigned_owner_team === owner_team);
  }
  if (cohort) {
    records = records.filter((r) => r.journey?.cohort_month === cohort);
  }
  if (search) {
    const s = search.toLowerCase().trim();
    records = records.filter(
      (r) =>
        r.display_name.toLowerCase().includes(s) ||
        r.participant_id.toLowerCase().includes(s) ||
        (r.contact_email || '').toLowerCase().includes(s) ||
        r.county.toLowerCase().includes(s)
    );
  }

  res.json({ participants: records, total: records.length });
});

growthRouter.get('/api/growth/participants/:type/:id', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;

  const { type, id } = req.params;
  if (!VALID_TYPES.includes(type as GrowthParticipantType)) {
    return res.status(400).json({ error: 'Invalid participant_type.' });
  }

  const db = ensureGrowthCollections();
  const records = syncGrowthCentreFromProductionData();
  const participant = records.find((r) => r.participant_type === type && r.participant_id === id);
  if (!participant) {
    return res.status(404).json({ error: 'Participant not found.' });
  }

  const milestones = (db.journeyMilestones || [])
    .filter((m) => m.participant_type === type && m.is_active)
    .sort((a, b) => a.stage_order - b.stage_order);

  const events = (db.journeyEvents || []).filter(
    (e) => e.participant_type === type && e.participant_id === id
  );
  const tasks = (db.onboardingTasks || []).filter(
    (t) => t.participant_type === type && t.participant_id === id && !t.deleted_at
  );
  const commLogs = (db.growthCommunicationLogs || []).filter(
    (c) => c.participant_type === type && c.participant_id === id
  );
  const feedback = (db.participantFeedback || []).filter(
    (f) => f.participant_type === type && f.participant_id === id
  );
  const referrals = (db.referralRecords || []).filter(
    (r) => (r.referrer_type === type && r.referrer_id === id) || r.referred_participant_id === id
  );

  res.json({
    participant,
    milestones,
    events,
    tasks,
    communication_logs: commLogs,
    feedback,
    referrals,
  });
});

growthRouter.post('/api/growth/participants/:type/:id/assign-owner', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;

  const { type, id } = req.params;
  const { owner_team, owner_user_id, owner_user_name, notes } = req.body;
  if (!VALID_TYPES.includes(type as GrowthParticipantType)) {
    return res.status(400).json({ error: 'Invalid participant_type.' });
  }
  if (!VALID_OWNER_TEAMS.includes(owner_team)) {
    return res.status(400).json({ error: 'Invalid owner_team.' });
  }

  const db = ensureGrowthCollections();
  const records = syncGrowthCentreFromProductionData();
  const participant = records.find((r) => r.participant_type === type && r.participant_id === id);
  if (!participant) return res.status(404).json({ error: 'Participant not found.' });

  const nowIso = new Date().toISOString();
  const assignment = {
    id: `ama-${type}-${id}`,
    participant_type: type as GrowthParticipantType,
    participant_id: id,
    participant_name: participant.display_name,
    owner_team: owner_team as GrowthOwnerTeam,
    owner_user_id: owner_user_id || admin.id,
    owner_user_name: owner_user_name || `${owner_team} Lead`,
    assigned_by_name: admin.name,
    notes: notes ? sanitizeClinicalText(notes) : undefined,
    assigned_at: nowIso,
    updated_at: nowIso,
  };

  const idx = db.accountManagerAssignments!.findIndex(
    (a) => a.participant_type === type && a.participant_id === id
  );
  if (idx >= 0) db.accountManagerAssignments![idx] = assignment;
  else db.accountManagerAssignments!.push(assignment);

  if (participant.journey) {
    participant.journey.assigned_owner_team = owner_team;
    participant.journey.assigned_owner_id = assignment.owner_user_id;
    participant.journey.assigned_owner_name = assignment.owner_user_name;
  }

  appendGrowthAudit(
    admin,
    'GROWTH_OWNER_ASSIGNED',
    'info',
    `Assigned ${participant.display_name} (${type}:${id}) to ${owner_team} (${assignment.owner_user_name}).`
  );
  storageManager.saveImmediate();
  res.json({ success: true, assignment });
});

growthRouter.post('/api/growth/participants/:type/:id/journey-action', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;

  const { type, id } = req.params;
  const { action, stage_key, reason } = req.body as {
    action: 'pause' | 'resume' | 'advance_milestone' | 'reverse_milestone' | 'exclude' | 'mark_churned';
    stage_key?: string;
    reason?: string;
  };

  if (!VALID_TYPES.includes(type as GrowthParticipantType)) {
    return res.status(400).json({ error: 'Invalid participant_type.' });
  }
  if (!reason || !reason.trim()) {
    return res.status(400).json({ error: 'A mandatory audit reason is required for manual journey overrides.' });
  }

  const db = ensureGrowthCollections();
  syncGrowthCentreFromProductionData();
  const journey = (db.participantJourneys || []).find(
    (j) => j.participant_type === type && j.participant_id === id && !j.deleted_at
  );
  if (!journey) return res.status(404).json({ error: 'Participant journey not found.' });

  const nowIso = new Date().toISOString();
  const cleanReason = sanitizeClinicalText(reason.trim());

  if (action === 'pause') {
    journey.journey_status = 'paused';
    journey.paused_reason = cleanReason;
  } else if (action === 'exclude') {
    journey.journey_status = 'excluded';
    journey.paused_reason = cleanReason;
  } else if (action === 'mark_churned') {
    journey.journey_status = 'churned';
    journey.paused_reason = cleanReason;
  } else if (action === 'resume') {
    journey.paused_reason = null;
    journey.journey_status = journey.is_activated ? 'activated' : 'in_progress';
  } else if (action === 'advance_milestone' || action === 'reverse_milestone') {
    if (!stage_key || !journey.milestone_states[stage_key]) {
      return res.status(400).json({ error: 'Valid stage_key is required to advance or reverse a milestone.' });
    }
    const targetMilestone = (db.journeyMilestones || []).find(
      (m) => m.participant_type === type && m.stage_key === stage_key
    );
    if (action === 'advance_milestone') {
      // Enforce prerequisite for healthcare_professional listing/activation
      if (type === 'healthcare_professional' && targetMilestone?.is_activation_milestone) {
        const hcp = (db.healthcareProfessionals || []).find((h) => h.id === id);
        if (!hcp?.is_verified) {
          return res.status(400).json({
            error: 'Prerequisite blocked: Healthcare professional board credentials must be verified before activation.',
          });
        }
      }
      journey.milestone_states[stage_key].status = 'completed';
      journey.milestone_states[stage_key].completed_at = nowIso;
      journey.milestone_states[stage_key].completed_by = `Manual Override (${admin.name})`;
      journey.milestone_states[stage_key].override_note = cleanReason;
      if (targetMilestone?.is_activation_milestone) {
        journey.is_activated = true;
        journey.activated_at = journey.activated_at || nowIso;
      }
    } else {
      journey.milestone_states[stage_key].status = 'pending';
      journey.milestone_states[stage_key].completed_at = undefined;
      journey.milestone_states[stage_key].override_note = `Reversed by ${admin.name}: ${cleanReason}`;
      if (targetMilestone?.is_activation_milestone) {
        journey.is_activated = false;
        journey.activated_at = undefined;
      }
    }
  } else {
    return res.status(400).json({ error: 'Unsupported manual journey action.' });
  }

  journey.updated_at = nowIso;
  syncGrowthCentreFromProductionData();
  appendGrowthAudit(
    admin,
    'GROWTH_JOURNEY_MANUAL_OVERRIDE',
    'medium',
    `Action="${action}"${stage_key ? ` stage="${stage_key}"` : ''} on ${type}:${id} (${journey.participant_name}). Reason: ${cleanReason}`
  );
  storageManager.saveImmediate();
  res.json({ success: true, journey });
});

// ====================================================
// 3. IDEMPOTENT EVENT INGESTION & JOURNEY DEFINITIONS
// ====================================================

growthRouter.post('/api/growth/events', async (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;

  const { event_key, participant_type, participant_id, event_type, source_system, source_record_id, metadata } = req.body;
  if (!event_key || !participant_type || !participant_id || !event_type) {
    return res.status(400).json({ error: 'event_key, participant_type, participant_id, and event_type are required.' });
  }
  if (!VALID_TYPES.includes(participant_type)) {
    return res.status(400).json({ error: 'Invalid participant_type.' });
  }

  const result = await recordGrowthLifecycleEvent({
    event_key,
    participant_type,
    participant_id,
    event_type,
    source_system: source_system || 'superadmin_growth_api',
    source_record_id,
    metadata,
    actor: admin,
  });

  storageManager.saveImmediate();
  res.status(result.duplicate ? 200 : 201).json({
    success: true,
    duplicate: result.duplicate,
    event: result.event,
    journey: result.journey,
  });
});

growthRouter.get('/api/growth/journeys/definitions', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = ensureGrowthCollections();
  res.json({
    definitions: db.journeyDefinitions || [],
    milestones: (db.journeyMilestones || []).sort((a, b) => a.stage_order - b.stage_order),
  });
});

growthRouter.put('/api/growth/journeys/milestones/:id', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;

  const db = ensureGrowthCollections();
  const milestone = (db.journeyMilestones || []).find((m) => m.id === req.params.id);
  if (!milestone) return res.status(404).json({ error: 'Milestone definition not found.' });

  const { target_day, sla_hours, owner_team, auto_task_on_overdue, default_template_key, is_active, title, description } = req.body;
  if (typeof target_day === 'number' && target_day >= 0) milestone.target_day = target_day;
  if (typeof sla_hours === 'number' || sla_hours === null) milestone.sla_hours = sla_hours ?? undefined;
  if (owner_team && VALID_OWNER_TEAMS.includes(owner_team)) milestone.owner_team = owner_team;
  if (typeof auto_task_on_overdue === 'boolean') milestone.auto_task_on_overdue = auto_task_on_overdue;
  if (default_template_key !== undefined) milestone.default_template_key = default_template_key || undefined;
  if (typeof is_active === 'boolean') milestone.is_active = is_active;
  if (title) milestone.title = sanitizeClinicalText(title);
  if (description !== undefined) milestone.description = sanitizeClinicalText(description);
  milestone.updated_at = new Date().toISOString();

  appendGrowthAudit(
    admin,
    'GROWTH_MILESTONE_CONFIG_UPDATED',
    'info',
    `Updated milestone configuration ${milestone.stage_key} (${milestone.participant_type}): Day ${milestone.target_day}, owner=${milestone.owner_team}, active=${milestone.is_active}.`
  );
  storageManager.saveImmediate();
  res.json({ success: true, milestone });
});

// ====================================================
// 4. HEALTH SCORE WEIGHTS & AT-RISK MONITORING
// ====================================================

growthRouter.get('/api/growth/weights', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = ensureGrowthCollections();
  res.json({ weights: db.growthHealthWeightConfigs || [] });
});

growthRouter.put('/api/growth/weights/:type', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const type = req.params.type as GrowthParticipantType;
  if (!VALID_TYPES.includes(type)) {
    return res.status(400).json({ error: 'Invalid participant type.' });
  }

  const { core_activity_pct, engagement_pct, quality_pct, responsiveness_pct, retention_pct } = req.body;
  const total =
    Number(core_activity_pct) +
    Number(engagement_pct) +
    Number(quality_pct) +
    Number(responsiveness_pct) +
    Number(retention_pct);
  if (Math.round(total) !== 100) {
    return res.status(400).json({ error: `Health score dimension weights must total 100% (received ${total}%).` });
  }

  const db = ensureGrowthCollections();
  const nowIso = new Date().toISOString();
  const updated = {
    participant_type: type,
    core_activity_pct: Number(core_activity_pct),
    engagement_pct: Number(engagement_pct),
    quality_pct: Number(quality_pct),
    responsiveness_pct: Number(responsiveness_pct),
    retention_pct: Number(retention_pct),
    updated_by_name: admin.name,
    updated_at: nowIso,
  };

  const idx = db.growthHealthWeightConfigs!.findIndex((w) => w.participant_type === type);
  if (idx >= 0) db.growthHealthWeightConfigs![idx] = updated;
  else db.growthHealthWeightConfigs!.push(updated);

  syncGrowthCentreFromProductionData();
  appendGrowthAudit(admin, 'GROWTH_WEIGHTS_UPDATED', 'info', `Updated health score weights for ${type} to ${core_activity_pct}/${engagement_pct}/${quality_pct}/${responsiveness_pct}/${retention_pct}.`);
  storageManager.saveImmediate();
  res.json({ success: true, config: updated });
});

growthRouter.get('/api/growth/health-scores', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const participants = syncGrowthCentreFromProductionData();
  const { type, band } = req.query as Record<string, string>;
  let list = participants.map((p) => p.health!).filter(Boolean);
  if (type && VALID_TYPES.includes(type as GrowthParticipantType)) {
    list = list.filter((h) => h.participant_type === type);
  }
  if (band) {
    list = list.filter((h) => h.band === band);
  }
  res.json({ health_scores: list });
});

// ====================================================
// 5. ONBOARDING TASK MANAGER
// ====================================================

growthRouter.get('/api/growth/tasks', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  syncGrowthCentreFromProductionData();
  const db = ensureGrowthCollections();
  const { team, status, participant_type } = req.query as Record<string, string>;
  let tasks = (db.onboardingTasks || []).filter((t) => !t.deleted_at);
  if (team) tasks = tasks.filter((t) => t.assigned_team === team);
  if (status) tasks = tasks.filter((t) => t.status === status);
  if (participant_type) tasks = tasks.filter((t) => t.participant_type === participant_type);
  res.json({ tasks });
});

growthRouter.post('/api/growth/tasks', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;

  const { participant_type, participant_id, title, description, task_type, assigned_team, priority, due_at } = req.body;
  if (!participant_type || !participant_id || !title || !assigned_team) {
    return res.status(400).json({ error: 'participant_type, participant_id, title, and assigned_team are required.' });
  }
  if (!VALID_OWNER_TEAMS.includes(assigned_team)) {
    return res.status(400).json({ error: 'Invalid assigned_team.' });
  }

  const db = ensureGrowthCollections();
  const participants = syncGrowthCentreFromProductionData();
  const participant = participants.find(
    (p) => p.participant_type === participant_type && p.participant_id === participant_id
  );
  if (!participant) return res.status(404).json({ error: 'Participant not found.' });

  const nowIso = new Date().toISOString();
  const task: OnboardingTask = {
    id: `task-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    task_code: `TSK-${Date.now().toString().slice(-6)}`,
    participant_type,
    participant_id,
    participant_name: participant.display_name,
    pharmacy_id: participant.journey?.pharmacy_id,
    journey_id: participant.journey?.journey_id,
    title: sanitizeClinicalText(title),
    description: sanitizeClinicalText(description || ''),
    task_type: task_type || 'custom',
    assigned_team,
    priority: priority || 'medium',
    status: 'open',
    due_at: due_at || new Date(Date.now() + 48 * 3600000).toISOString(),
    created_by_id: admin.id,
    created_by_name: admin.name,
    created_at: nowIso,
    updated_at: nowIso,
    deleted_at: null,
  };

  db.onboardingTasks!.unshift(task);
  appendGrowthAudit(admin, 'GROWTH_TASK_CREATED', 'info', `Created onboarding task ${task.task_code} (${assigned_team}) for ${participant.display_name}.`);
  storageManager.saveImmediate();
  res.status(201).json({ success: true, task });
});

growthRouter.patch('/api/growth/tasks/:id', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = ensureGrowthCollections();
  const task = (db.onboardingTasks || []).find((t) => t.id === req.params.id && !t.deleted_at);
  if (!task) return res.status(404).json({ error: 'Task not found.' });

  const { status, assigned_team, priority, resolution_notes } = req.body;
  const nowIso = new Date().toISOString();
  if (status) {
    task.status = status;
    if (status === 'completed') task.completed_at = nowIso;
  }
  if (assigned_team && VALID_OWNER_TEAMS.includes(assigned_team)) task.assigned_team = assigned_team;
  if (priority) task.priority = priority;
  if (resolution_notes !== undefined) task.resolution_notes = sanitizeClinicalText(resolution_notes);
  task.updated_at = nowIso;

  appendGrowthAudit(admin, 'GROWTH_TASK_UPDATED', 'info', `Updated task ${task.task_code} -> status=${task.status}, team=${task.assigned_team}.`);
  storageManager.saveImmediate();
  res.json({ success: true, task });
});

// ====================================================
// 6. COMMUNICATION TEMPLATES & CONSENT-ENFORCED DISPATCH
// ====================================================

growthRouter.get('/api/growth/templates', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = ensureGrowthCollections();
  res.json({ templates: db.growthCommunicationTemplates || [] });
});

growthRouter.put('/api/growth/templates/:id', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = ensureGrowthCollections();
  const tpl = (db.growthCommunicationTemplates || []).find((t) => t.id === req.params.id);
  if (!tpl) return res.status(404).json({ error: 'Template not found.' });

  const { title, channel, message_category, subject, body_template, delay_hours_after_trigger, is_active } = req.body;
  if (title) tpl.title = sanitizeClinicalText(title);
  if (channel) tpl.channel = channel;
  if (message_category) tpl.message_category = message_category;
  if (subject !== undefined) tpl.subject = sanitizeClinicalText(subject);
  if (body_template) tpl.body_template = sanitizeClinicalText(body_template);
  if (typeof delay_hours_after_trigger === 'number') tpl.delay_hours_after_trigger = delay_hours_after_trigger;
  if (typeof is_active === 'boolean') tpl.is_active = is_active;
  tpl.updated_at = new Date().toISOString();

  appendGrowthAudit(admin, 'GROWTH_TEMPLATE_UPDATED', 'info', `Updated communication template ${tpl.template_key}.`);
  storageManager.saveImmediate();
  res.json({ success: true, template: tpl });
});

growthRouter.get('/api/growth/communications', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = ensureGrowthCollections();
  res.json({ logs: db.growthCommunicationLogs || [] });
});

growthRouter.post('/api/growth/communications/send', async (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;

  const { participant_type, participant_id, template_key, channel, message_category, subject, body_override, dedup_suffix } = req.body as {
    participant_type: GrowthParticipantType;
    participant_id: string;
    template_key?: string;
    channel?: GrowthCommunicationChannel;
    message_category?: 'transactional' | 'onboarding' | 'retention' | 'marketing';
    subject?: string;
    body_override?: string;
    dedup_suffix?: string;
  };

  if (!participant_type || !participant_id) {
    return res.status(400).json({ error: 'participant_type and participant_id are required.' });
  }

  try {
    const result = await dispatchGrowthCommunication({
      participant_type,
      participant_id,
      template_key,
      channel,
      message_category,
      subject,
      body_override,
      dedup_suffix,
      actor: admin,
    });
    storageManager.saveImmediate();
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(404).json({ error: err.message });
  }
});

growthRouter.post('/api/growth/communications/:id/retry', async (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = ensureGrowthCollections();
  const log = (db.growthCommunicationLogs || []).find((l) => l.id === req.params.id);
  if (!log) return res.status(404).json({ error: 'Communication log not found.' });

  if (log.delivery_status === 'suppressed_opt_out' || log.delivery_status === 'suppressed_complaint') {
    return res.status(400).json({ error: `Cannot retry suppressed communication (${log.suppression_reason}).` });
  }

  log.retry_count += 1;
  log.delivery_status = 'delivered';
  log.updated_at = new Date().toISOString();
  appendGrowthAudit(admin, 'GROWTH_COMMUNICATION_RETRIED', 'info', `Retried communication ${log.id} to ${log.participant_name}.`);
  storageManager.saveImmediate();
  res.json({ success: true, log });
});

// ====================================================
// 7. FEEDBACK, COMPLAINTS & PROMO SUPPRESSION
// ====================================================

growthRouter.get('/api/growth/feedback', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = ensureGrowthCollections();
  res.json({ feedback: db.participantFeedback || [] });
});

// Allows SuperAdmin OR an authenticated participant submitting their own non-clinical feedback
growthRouter.post('/api/growth/feedback', (req: AuthedReq, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const {
    participant_type,
    participant_id,
    feedback_type,
    rating_1_to_5,
    nps_score_0_to_10,
    category,
    comment,
    linked_order_or_ticket_id,
  } = req.body;

  // Enforce ownership for non-superadmin callers
  let targetType = participant_type as GrowthParticipantType;
  let targetId = participant_id as string;
  if (user.role !== 'superadmin') {
    if (user.role === 'patient') {
      targetType = 'customer';
      targetId = user.associated_patient_id || user.id;
    } else if (user.role === 'courier') {
      targetType = 'courier';
      targetId = user.employee_id || user.id;
    } else {
      targetType = 'pharmacy';
      targetId = user.pharmacy_id;
    }
  }

  if (!targetType || !targetId || !feedback_type) {
    return res.status(400).json({ error: 'participant_type, participant_id, and feedback_type are required.' });
  }

  const db = ensureGrowthCollections();
  const participants = syncGrowthCentreFromProductionData();
  const participant = participants.find((p) => p.participant_type === targetType && p.participant_id === targetId);
  const isComplaint = feedback_type === 'complaint' || (typeof rating_1_to_5 === 'number' && rating_1_to_5 <= 2);

  const nowIso = new Date().toISOString();
  const record: ParticipantFeedback = {
    id: `fb-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    feedback_code: `FDB-${Date.now().toString().slice(-6)}`,
    participant_type: targetType,
    participant_id: targetId,
    participant_name: participant?.display_name || user.name,
    pharmacy_id: participant?.journey?.pharmacy_id,
    feedback_type,
    rating_1_to_5: typeof rating_1_to_5 === 'number' ? rating_1_to_5 : undefined,
    nps_score_0_to_10: typeof nps_score_0_to_10 === 'number' ? nps_score_0_to_10 : undefined,
    category: sanitizeClinicalText(category || 'service_experience'),
    comment: sanitizeClinicalText(comment || ''),
    linked_order_or_ticket_id,
    status: isComplaint ? 'open' : 'acknowledged',
    suppress_promos: isComplaint,
    created_at: nowIso,
    updated_at: nowIso,
  };

  db.participantFeedback!.unshift(record);
  if (isComplaint) {
    db.onboardingTasks!.unshift({
      id: `task-fb-${record.id}`,
      task_code: `CMP-${Date.now().toString().slice(-5)}`,
      participant_type: targetType,
      participant_id: targetId,
      participant_name: record.participant_name,
      title: `Resolve Service Complaint (${record.feedback_code})`,
      description: `${record.category}: ${record.comment || 'Low rating / complaint logged.'}`,
      task_type: 'complaint_followup',
      assigned_team: participant?.journey?.assigned_owner_team || 'Customer Success',
      priority: 'high',
      status: 'open',
      due_at: new Date(Date.now() + 24 * 3600000).toISOString(),
      created_by_id: user.id,
      created_by_name: user.name,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    });
  }

  syncGrowthCentreFromProductionData();
  appendGrowthAudit(user, 'GROWTH_FEEDBACK_RECORDED', isComplaint ? 'medium' : 'info', `Logged ${feedback_type} (${record.feedback_code}) for ${record.participant_name}.`);
  storageManager.saveImmediate();
  res.status(201).json({ success: true, feedback: record });
});

growthRouter.patch('/api/growth/feedback/:id', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = ensureGrowthCollections();
  const fb = (db.participantFeedback || []).find((f) => f.id === req.params.id);
  if (!fb) return res.status(404).json({ error: 'Feedback entry not found.' });

  const { status, resolution_notes, suppress_promos } = req.body;
  const nowIso = new Date().toISOString();
  if (status) {
    fb.status = status;
    if (status === 'resolved') {
      fb.resolved_at = nowIso;
      fb.resolved_by_name = admin.name;
      fb.suppress_promos = false;
    }
  }
  if (typeof suppress_promos === 'boolean') fb.suppress_promos = suppress_promos;
  if (resolution_notes !== undefined) fb.resolution_notes = sanitizeClinicalText(resolution_notes);
  fb.updated_at = nowIso;

  syncGrowthCentreFromProductionData();
  appendGrowthAudit(admin, 'GROWTH_FEEDBACK_UPDATED', 'info', `Updated feedback ${fb.feedback_code} -> status=${fb.status}.`);
  storageManager.saveImmediate();
  res.json({ success: true, feedback: fb });
});

// ====================================================
// 8. REFERRALS MANAGEMENT
// ====================================================

growthRouter.get('/api/growth/referrals', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = ensureGrowthCollections();
  res.json({ referrals: db.referralRecords || [] });
});

growthRouter.post('/api/growth/referrals', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;

  const { referrer_type, referrer_id, referred_type, referred_name, referred_contact, reward_type, reward_amount_kes, notes } = req.body;
  if (!referrer_type || !referrer_id || !referred_type || !referred_name || !referred_contact) {
    return res.status(400).json({ error: 'referrer_type, referrer_id, referred_type, referred_name, and referred_contact are required.' });
  }

  const db = ensureGrowthCollections();
  const participants = syncGrowthCentreFromProductionData();
  const referrer = participants.find((p) => p.participant_type === referrer_type && p.participant_id === referrer_id);
  const nowIso = new Date().toISOString();

  const ref: ReferralRecord = {
    id: `ref-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    referral_code: `AFYA-REF-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    referrer_type,
    referrer_id,
    referrer_name: referrer?.display_name || referrer_id,
    referred_type,
    referred_name: sanitizeClinicalText(referred_name),
    referred_contact,
    status: 'invited',
    reward_type: reward_type || 'credit_kes',
    reward_amount_kes: Number(reward_amount_kes || 250),
    notes: notes ? sanitizeClinicalText(notes) : undefined,
    invited_at: nowIso,
    updated_at: nowIso,
  };

  db.referralRecords!.unshift(ref);
  appendGrowthAudit(admin, 'GROWTH_REFERRAL_CREATED', 'info', `Created referral ${ref.referral_code} from ${ref.referrer_name} -> ${ref.referred_name}.`);
  storageManager.saveImmediate();
  res.status(201).json({ success: true, referral: ref });
});

growthRouter.patch('/api/growth/referrals/:id', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = ensureGrowthCollections();
  const ref = (db.referralRecords || []).find((r) => r.id === req.params.id);
  if (!ref) return res.status(404).json({ error: 'Referral not found.' });

  const { status, referred_participant_id, reward_amount_kes, notes } = req.body;
  const nowIso = new Date().toISOString();
  if (status) {
    ref.status = status;
    if (status === 'registered' && !ref.registered_at) ref.registered_at = nowIso;
    if ((status === 'activated' || status === 'reward_eligible') && !ref.activated_at) ref.activated_at = nowIso;
    if (status === 'rewarded') ref.rewarded_at = nowIso;
  }
  if (referred_participant_id) ref.referred_participant_id = referred_participant_id;
  if (typeof reward_amount_kes === 'number') ref.reward_amount_kes = reward_amount_kes;
  if (notes !== undefined) ref.notes = sanitizeClinicalText(notes);
  ref.updated_at = nowIso;

  appendGrowthAudit(admin, 'GROWTH_REFERRAL_UPDATED', 'info', `Updated referral ${ref.referral_code} -> status=${ref.status}.`);
  storageManager.saveImmediate();
  res.json({ success: true, referral: ref });
});

// ====================================================
// 9. COMMERCIAL REPORTS (15 CSV EXPORTS) & AUDIT LOGS
// ====================================================

growthRouter.get('/api/growth/reports/catalog', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  res.json({ reports: GROWTH_EXPORT_REPORT_CATALOG });
});

growthRouter.get('/api/growth/reports/export/:reportKey', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;

  try {
    const { county, owner_team, participant_type, format } = req.query as Record<string, string>;
    const result = generateGrowthCsvReport(req.params.reportKey, {
      county,
      owner_team,
      participant_type,
    });

    appendGrowthAudit(
      admin,
      'GROWTH_REPORT_EXPORTED',
      'info',
      `Exported report "${result.report_title}" (${result.row_count} rows, format=${format || 'csv'}).`
    );
    storageManager.scheduleSave();

    if (format === 'json') {
      return res.json(result);
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.send(result.csv);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

growthRouter.get('/api/growth/audit-logs', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = ensureGrowthCollections();
  const logs = (db.auditLogs || []).filter(
    (l) => l.event.startsWith('GROWTH_') || l.pharmacy_name === 'AfyaConnect Growth & Success Centre'
  );
  res.json({ logs });
});
