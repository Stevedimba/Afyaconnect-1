import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  FeatureEntitlement,
  FeatureId,
  PackageDefinition,
  SubscriptionTier,
  TenantSubscription,
} from '../../types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../../');
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const PACKAGES_FILE = path.resolve(DATA_DIR, 'subscription_packages.json');

export class FeatureEntitlementEngine {
  public packages: Record<string, PackageDefinition> = {
    basic: {
      id: 'basic',
      name: 'AfyaCare Basic',
      monthly_price_kes: 1500,
      annual_price_kes: 15000,
      badge: 'Starter Operations',
      description: 'Digital pharmacy operations, inventory, FEFO batch tracking, POS & basic patient records.',
      target_customer: 'Small independent retail pharmacies and community dispensaries.',
      is_active: true,
      storage_limit_gb: 5,
      analytics_access: 'basic',
      support_level: 'standard_email',
      overage_pricing: {
        extra_user_kes_per_month: 500,
        extra_branch_kes_per_month: 1200,
        extra_1k_patients_kes: 500,
        extra_sms_kes: 1.00,
        extra_whatsapp_kes: 2.80,
      },
      limits: {
        max_staff_users: 3,
        max_branches: 1,
        max_patient_records: 1000,
        sms_monthly_allowance: 500,
        whatsapp_monthly_allowance: 0,
        voice_monthly_minutes: 0,
        campaigns_monthly_max: 0,
        api_access_allowed: false,
      },
      features_summary: [
        'Point of Sale (POS) & Receipting',
        'Inventory Management & Stock Adjustment',
        'FEFO Expiry Tracking & Batch Management',
        'Suppliers & Purchases Log',
        'Basic Patient Profile & Prescription History',
        'Audit Trail & User Activity Logs',
        'Basic SMS Transactional Notifications',
        '3 Staff Users · 1 Branch · 1,000 Patients',
      ],
      trial_days: 14,
      grace_period_days: 5,
    },
    standard: {
      id: 'standard',
      name: 'AfyaCare Standard',
      monthly_price_kes: 3500,
      annual_price_kes: 35000,
      badge: 'Most Popular',
      description: 'Comprehensive patient CRM, chronic-care disease registry, automated refill reminders & growth analytics.',
      target_customer: 'Established and growing retail pharmacies seeking chronic patient loyalty and repeat refills.',
      is_active: true,
      storage_limit_gb: 25,
      analytics_access: 'advanced',
      support_level: 'priority_sla',
      overage_pricing: {
        extra_user_kes_per_month: 400,
        extra_branch_kes_per_month: 1000,
        extra_1k_patients_kes: 400,
        extra_sms_kes: 0.90,
        extra_whatsapp_kes: 2.50,
      },
      limits: {
        max_staff_users: 10,
        max_branches: 1,
        max_patient_records: 5000,
        sms_monthly_allowance: 2500,
        whatsapp_monthly_allowance: 1000,
        voice_monthly_minutes: 0,
        campaigns_monthly_max: 10,
        api_access_allowed: false,
      },
      features_summary: [
        'Everything in Basic included',
        'Advanced Patient CRM (Segmentation, Tags, Timeline)',
        'Chronic-Disease Registry (Hypertension, Diabetes, Asthma)',
        'Automated Refill Schedules & Missed-Refill Alerts',
        'WhatsApp Cloud & Multi-Channel Patient Reminders',
        'Patient Reactivation Campaigns & Response Tracking',
        'Repeat Customer & Adherence Analytics',
        '10 Staff Users · 1 Branch · 5,000 Patients',
      ],
      trial_days: 14,
      grace_period_days: 7,
    },
    premium: {
      id: 'premium',
      name: 'AfyaCare Premium',
      monthly_price_kes: 7500,
      annual_price_kes: 75000,
      badge: 'Enterprise & Chains',
      description: 'Multi-branch operations, automated voice campaigns, claims reconciliation, executive ROI & developer APIs.',
      target_customer: 'High-volume pharmacies, pharmacy chains, hospital dispensaries and healthcare institutions.',
      is_active: true,
      storage_limit_gb: 100,
      analytics_access: 'executive',
      support_level: 'dedicated_manager',
      overage_pricing: {
        extra_user_kes_per_month: 300,
        extra_branch_kes_per_month: 800,
        extra_1k_patients_kes: 300,
        extra_sms_kes: 0.75,
        extra_whatsapp_kes: 2.20,
      },
      limits: {
        max_staff_users: 50, // Unlimited fair-use
        max_branches: 10,
        max_patient_records: 25000,
        sms_monthly_allowance: 10000,
        whatsapp_monthly_allowance: 5000,
        voice_monthly_minutes: 200,
        campaigns_monthly_max: 50,
        api_access_allowed: true,
      },
      features_summary: [
        'Everything in Standard included',
        'Multi-Branch Management & Consolidated Reporting',
        'Cross-Branch Stock Visibility & Transfers',
        'Interactive Voice (IVR) & Automated Voice Reminders',
        'SHA / Insurance Claims Reconciliation Workflow',
        'Advanced Risk Stratification & Clinical Escalations',
        'Executive Dashboard & Patient Lifetime Value (LTV)',
        'Developer REST APIs, Webhooks & Priority 24/7 SLA',
      ],
      trial_days: 30,
      grace_period_days: 14,
    },
  };

  public features: Record<FeatureId, FeatureEntitlement> = {
    pos_operations: {
      feature_id: 'pos_operations',
      feature_name: 'Point of Sale (POS)',
      description: 'Quick product dispensing, receipt generation, M-Pesa/Cash split tenders and daily shift reconciliations.',
      category: 'operations',
      basic_enabled: true,
      standard_enabled: true,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'basic',
      benefits: ['Fast patient checkout', 'M-Pesa reference capture', 'Automated shift receipts'],
    },
    catalogue_inventory: {
      feature_id: 'catalogue_inventory',
      feature_name: 'Catalogue & Inventory Management',
      description: 'Full pharmaceutical product catalogue, purchase orders, supplier management and stock adjustments.',
      category: 'operations',
      basic_enabled: true,
      standard_enabled: true,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'basic',
      benefits: ['Real-time stock ledger', 'Reorder point alerts', 'Supplier performance tracking'],
    },
    expiry_fefo_batches: {
      feature_id: 'expiry_fefo_batches',
      feature_name: 'FEFO & Batch Expiry Tracking',
      description: 'First-Expired-First-Out dispensing enforcement, batch recall tools, and 30/60/90-day expiry warning triggers.',
      category: 'operations',
      basic_enabled: true,
      standard_enabled: true,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'basic',
      benefits: ['Zero dead-stock waste', 'PPB safety compliance', 'Automated discount prompts for near-expiry'],
    },
    basic_sales_reports: {
      feature_id: 'basic_sales_reports',
      feature_name: 'Basic Sales & Expense Reporting',
      description: 'Daily cashbook, gross profit calculations, expense logging and basic revenue trends.',
      category: 'analytics',
      basic_enabled: true,
      standard_enabled: true,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'basic',
      benefits: ['End-of-day Z-Report', 'Expense audit log', 'Margin transparency'],
    },
    basic_patient_profile: {
      feature_id: 'basic_patient_profile',
      feature_name: 'Basic Patient Demographics',
      description: 'Patient contact info, emergency contacts, allergy flags and dispensing history.',
      category: 'crm',
      basic_enabled: true,
      standard_enabled: true,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'basic',
      benefits: ['Digital patient register', 'Allergy safety warnings', 'Quick prescription lookups'],
    },
    compliance_audit_trail: {
      feature_id: 'compliance_audit_trail',
      feature_name: 'Audit Trail & Compliance Logging',
      description: 'Immutable access and action logs conforming to Kenya ODPC and PPB telepharmacy regulations.',
      category: 'enterprise',
      basic_enabled: true,
      standard_enabled: true,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'basic',
      benefits: ['Tamper-evident logs', 'Data export rights', 'Inspector-ready posture'],
    },
    basic_sms: {
      feature_id: 'basic_sms',
      feature_name: 'Basic SMS Messaging',
      description: 'Transactional SMS for prescription receipting and manual one-off patient notifications.',
      category: 'communication',
      basic_enabled: true,
      standard_enabled: true,
      premium_enabled: true,
      overage_allowed: true,
      required_plan: 'basic',
      benefits: ['Instant SMS dispatch', 'Direct carrier interconnect', 'Usage metering'],
    },

    // STANDARD FEATURES
    patient_crm: {
      feature_id: 'patient_crm',
      feature_name: 'Advanced Patient CRM',
      description: 'Comprehensive patient 360 profiling, tag taxonomy, communication consent logs, and clinical note history.',
      category: 'crm',
      basic_enabled: false,
      standard_enabled: true,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'standard',
      benefits: ['Segment patients by disease & value', 'Track customer lifetime touchpoints', 'Document clinical consultations'],
    },
    patient_segmentation: {
      feature_id: 'patient_segmentation',
      feature_name: 'Patient Cohort Segmentation',
      description: 'Filter patients by clinical status (Active, Inactive, At Risk, Refill Due) and disease categories.',
      category: 'crm',
      basic_enabled: false,
      standard_enabled: true,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'standard',
      benefits: ['Target high-value chronic patients', 'Run targeted outreach', 'Prevent customer churn'],
    },
    chronic_care: {
      feature_id: 'chronic_care',
      feature_name: 'Chronic Disease Care Management',
      description: 'Condition registries (Hypertension, Diabetes, Asthma), medication adherence scoring, and clinical vitals history.',
      category: 'clinical',
      basic_enabled: false,
      standard_enabled: true,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'standard',
      benefits: ['Kenya MOH guideline protocols', 'Adherence percentage tracking', 'Improve clinical patient outcomes'],
    },
    refill_management: {
      feature_id: 'refill_management',
      feature_name: 'Automated Refill Prediction Engine',
      description: 'Calculates upcoming refill dates from pill counts, alerts pharmacists 7 days prior, and tracks repeat dispenses.',
      category: 'clinical',
      basic_enabled: false,
      standard_enabled: true,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'standard',
      benefits: ['Predictable repeat prescription revenue', 'Zero lapsed therapy days', 'Queue view for daily outreach'],
    },
    automated_reminders: {
      feature_id: 'automated_reminders',
      feature_name: 'Automated Multi-Channel Reminders',
      description: 'Scheduled D-7, D-3, D0, and overdue alerts sent automatically via SMS, WhatsApp Cloud, or Email.',
      category: 'communication',
      basic_enabled: false,
      standard_enabled: true,
      premium_enabled: true,
      overage_allowed: true,
      required_plan: 'standard',
      benefits: ['Hands-free patient engagement', 'Customizable English & Kiswahili templates', 'High response rates'],
    },
    whatsapp_communication: {
      feature_id: 'whatsapp_communication',
      feature_name: 'Meta WhatsApp Cloud Messaging',
      description: 'Interactive WhatsApp refill prompts with one-tap confirmation buttons and verified brand mark.',
      category: 'communication',
      basic_enabled: false,
      standard_enabled: true,
      premium_enabled: true,
      overage_allowed: true,
      required_plan: 'standard',
      benefits: ['98% open rates in Kenya', 'Interactive buttons for fast refill orders', 'Rich media support'],
    },
    patient_reactivation: {
      feature_id: 'patient_reactivation',
      feature_name: 'Lapsed Patient Reactivation Engine',
      description: 'Identifies patients who have not refilled in 45+ days and generates targeted reactivation campaigns.',
      category: 'crm',
      basic_enabled: false,
      standard_enabled: true,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'standard',
      benefits: ['Win back lost prescription business', 'Measure campaign return on investment', 'Preserve pharmacy market share'],
    },
    business_analytics: {
      feature_id: 'business_analytics',
      feature_name: 'Pharmacy Growth & Retention Analytics',
      description: 'Track repeat customer rate, refill conversion percentage, missed refills and chronic-patient revenue contribution.',
      category: 'analytics',
      basic_enabled: false,
      standard_enabled: true,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'standard',
      benefits: ['Understand patient retention economics', 'Identify top chronic revenue drivers', 'Staff productivity insights'],
    },

    // PREMIUM FEATURES
    multi_branch: {
      feature_id: 'multi_branch',
      feature_name: 'Multi-Branch & Chain Management',
      description: 'Central management of multiple pharmacy branches, consolidated revenue, cross-branch inventory lookups and transfers.',
      category: 'enterprise',
      basic_enabled: false,
      standard_enabled: false,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'premium',
      benefits: ['Centralized inventory balancing', 'Branch-level permission boundaries', 'Consolidated enterprise reporting'],
    },
    voice_communication: {
      feature_id: 'voice_communication',
      feature_name: 'Interactive Voice (IVR) & Click-to-Call',
      description: 'Carrier DID virtual numbers, WebRTC click-to-call consultation bridging, and automated outbound voice reminders.',
      category: 'communication',
      basic_enabled: false,
      standard_enabled: false,
      premium_enabled: true,
      overage_allowed: true,
      required_plan: 'premium',
      benefits: ['Reach elderly and illiterate patients', 'Direct clinical consultation recording', 'Dedicated Kenya DID numbers'],
    },
    advanced_campaigns: {
      feature_id: 'advanced_campaigns',
      feature_name: 'Advanced Lifecycle Automation',
      description: 'Multi-step patient journeys, dynamic behavioral triggers, custom templates and scheduling workflows.',
      category: 'crm',
      basic_enabled: false,
      standard_enabled: false,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'premium',
      benefits: ['Automated onboarding journeys', 'High-value customer rewards', 'Personalized patient engagement'],
    },
    advanced_chronic_care: {
      feature_id: 'advanced_chronic_care',
      feature_name: 'Risk Stratification & Clinical Escalation',
      description: 'AI-assisted adherence risk categorization, missed-refill escalation to supervising clinical pharmacists, and care circles.',
      category: 'clinical',
      basic_enabled: false,
      standard_enabled: false,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'premium',
      benefits: ['Prevent cardiovascular & diabetic emergencies', 'Sponsor/Caregiver notification loops', 'Hospital transition tracking'],
    },
    claims_management: {
      feature_id: 'claims_management',
      feature_name: 'SHA / Insurance Claims Reconciliation',
      description: 'Social Health Authority (SHA) and private health insurer claims submission, pre-authorization and remittance tracking.',
      category: 'operations',
      basic_enabled: false,
      standard_enabled: false,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'premium',
      benefits: ['Eliminate rejected claims', 'Faster insurance cash reconciliations', 'Pre-authorization checks'],
    },
    executive_analytics: {
      feature_id: 'executive_analytics',
      feature_name: 'Executive Dashboard & Patient Lifetime Value (LTV)',
      description: 'Cohort retention curves, campaign ROI, refill revenue forecasting, and branch-by-branch operational comparisons.',
      category: 'analytics',
      basic_enabled: false,
      standard_enabled: false,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'premium',
      benefits: ['Predictable cash-flow forecasting', 'Objective branch rankings', 'Investor & board reporting ready'],
    },
    api_webhooks: {
      feature_id: 'api_webhooks',
      feature_name: 'Developer REST APIs & Webhooks',
      description: 'Full programmatic access for ERP integration, custom telemedicine portals, and eTIMS middleware.',
      category: 'enterprise',
      basic_enabled: false,
      standard_enabled: false,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'premium',
      benefits: ['Connect to hospital EMRs', 'Automated third-party accounting sync', 'Custom webhook callbacks'],
    },
    predictive_alerts: {
      feature_id: 'predictive_alerts',
      feature_name: 'Predictive Stock & Adherence Alerts',
      description: 'Machine learning forecasting for seasonal disease spikes (malaria, flu) and high-risk patient dropout alerts.',
      category: 'analytics',
      basic_enabled: false,
      standard_enabled: false,
      premium_enabled: true,
      overage_allowed: false,
      required_plan: 'premium',
      benefits: ['Never run out of critical medicines', 'Proactive clinical interventions', 'Optimized working capital'],
    },
  };

  // In-memory tenant subscriptions registry
  private subscriptions: Map<string, TenantSubscription> = new Map();

  constructor() {
    this.loadPackagesFromDisk();
    this.seedDefaultSubscriptions();
  }

  public loadPackagesFromDisk(): void {
    try {
      if (fs.existsSync(PACKAGES_FILE)) {
        const raw = fs.readFileSync(PACKAGES_FILE, 'utf-8');
        const data = JSON.parse(raw);
        if (data && typeof data === 'object' && Object.keys(data).length > 0) {
          this.packages = { ...this.packages, ...data };
        }
      } else {
        this.savePackagesToDisk();
      }
    } catch (err) {
      console.error('Failed to load packages from disk:', err);
    }
  }

  public savePackagesToDisk(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(PACKAGES_FILE, JSON.stringify(this.packages, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to save packages to disk:', err);
    }
  }

  private seedDefaultSubscriptions() {
    // Pharmacy A: AfyaCare Heights Chemist -> STANDARD Plan (Communication: RP Digital STANDARD Bouquet)
    this.subscriptions.set('pharmacy-a', {
      tenant_id: 'pharmacy-a',
      plan: 'standard',
      status: 'ACTIVE',
      billing_cycle: 'monthly',
      start_date: '2026-01-01',
      renewal_date: '2026-10-31',
      monthly_fee_kes: 3500,
      currency: 'KES',
      communication_provider_id: 'RP_DIGITAL',
      communication_provider_name: 'RP Digital',
      communication_bouquet: 'STANDARD',
      communication_cost_kes: 4500,
      overage_cost_kes: 0,
      total_monthly_bill_kes: 8000,
      communication_billing_model: 'billed_separately',
      usage: {
        staff_users_count: 5,
        branches_count: 1,
        patient_records_count: 1420,
        sms_sent_this_month: 820, // 82% usage -> triggers 80% warning
        whatsapp_sent_this_month: 410,
        voice_minutes_this_month: 0,
        api_calls_this_month: 0,
        storage_used_gb: 18.4,
        campaigns_sent_this_month: 3,
        automated_reminders_this_month: 460,
      },
      limits: { ...this.packages.standard.limits },
    });

    // Pharmacy B: Eldoret Metro Pharmacy -> BASIC Plan (Communication: Mobile Sasa BASIC Bouquet)
    this.subscriptions.set('pharmacy-b', {
      tenant_id: 'pharmacy-b',
      plan: 'basic',
      status: 'ACTIVE',
      billing_cycle: 'monthly',
      start_date: '2026-03-01',
      renewal_date: '2026-10-31',
      monthly_fee_kes: 1500,
      currency: 'KES',
      communication_provider_id: 'MOBILE_SASA',
      communication_provider_name: 'Mobile Sasa',
      communication_bouquet: 'BASIC',
      communication_cost_kes: 1400,
      overage_cost_kes: 0,
      total_monthly_bill_kes: 2900,
      communication_billing_model: 'pass-through',
      usage: {
        staff_users_count: 2,
        branches_count: 1,
        patient_records_count: 920, // 92% -> triggers 90% stronger warning
        sms_sent_this_month: 460, // 92% of 500 Basic SMS allowance
        whatsapp_sent_this_month: 0,
        voice_minutes_this_month: 0,
        api_calls_this_month: 0,
        storage_used_gb: 4.6, // 92% of 5GB storage
        campaigns_sent_this_month: 0,
        automated_reminders_this_month: 120,
      },
      limits: { ...this.packages.basic.limits },
    });

    // Pharmacy C: Nairobi Prime Care -> PREMIUM Plan (Communication: Cellcom PREMIUM Bouquet)
    this.subscriptions.set('pharmacy-c', {
      tenant_id: 'pharmacy-c',
      plan: 'premium',
      status: 'ACTIVE',
      billing_cycle: 'annual',
      start_date: '2025-11-01',
      renewal_date: '2026-11-01',
      monthly_fee_kes: 7500,
      currency: 'KES',
      communication_provider_id: 'CELLCOM',
      communication_provider_name: 'Cellcom Africa',
      communication_bouquet: 'PREMIUM',
      communication_cost_kes: 9200,
      overage_cost_kes: 1875, // 2,500 overage SMS @ KES 0.75
      total_monthly_bill_kes: 18575,
      communication_billing_model: 'marked_up',
      usage: {
        staff_users_count: 18,
        branches_count: 4,
        patient_records_count: 12400,
        sms_sent_this_month: 12500, // 125% -> 100% exceeded overage policy active
        whatsapp_sent_this_month: 3200,
        voice_minutes_this_month: 110,
        api_calls_this_month: 1540,
        storage_used_gb: 42.5,
        campaigns_sent_this_month: 12,
        automated_reminders_this_month: 2150,
      },
      limits: { ...this.packages.premium.limits },
    });
  }

  // Get or initialize tenant subscription
  getSubscription(tenantId: string): TenantSubscription {
    let sub = this.subscriptions.get(tenantId);
    if (!sub) {
      // Default to Standard package for new pharmacies
      sub = {
        tenant_id: tenantId,
        plan: 'standard',
        status: 'ACTIVE',
        billing_cycle: 'monthly',
        start_date: new Date().toISOString().split('T')[0],
        renewal_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        monthly_fee_kes: 3500,
        currency: 'KES',
        communication_bouquet: 'STANDARD',
        communication_cost_kes: 7500,
        overage_cost_kes: 0,
        total_monthly_bill_kes: 11000,
        usage: {
          staff_users_count: 1,
          branches_count: 1,
          patient_records_count: 0,
          sms_sent_this_month: 0,
          whatsapp_sent_this_month: 0,
          voice_minutes_this_month: 0,
          campaigns_sent_this_month: 0,
          api_calls_this_month: 0,
        },
        limits: { ...this.packages.standard.limits },
      };
      this.subscriptions.set(tenantId, sub);
    }
    return sub;
  }

  // Core Entitlement Evaluation Engine (Rule 5 & 15)
  canAccessFeature(
    tenantId: string,
    featureId: FeatureId
  ): {
    allowed: boolean;
    reason?: string;
    current_plan: SubscriptionTier;
    required_plan: SubscriptionTier;
    feature_name: string;
    benefits: string[];
    monthly_price_kes: number;
  } {
    const sub = this.getSubscription(tenantId);
    const activePlan = (sub.demo_mode && sub.demo_plan) ? sub.demo_plan : sub.plan;
    const feat = this.features[featureId];

    if (!feat) {
      return {
        allowed: false,
        reason: `Feature [${featureId}] is not recognized in the AfyaCare capability catalogue.`,
        current_plan: activePlan,
        required_plan: 'premium',
        feature_name: featureId,
        benefits: [],
        monthly_price_kes: 7500,
      };
    }

    // Check plan enablement
    let isPlanEnabled = false;
    if (activePlan === 'basic') isPlanEnabled = feat.basic_enabled;
    else if (activePlan === 'standard') isPlanEnabled = feat.standard_enabled;
    else if (activePlan === 'premium') isPlanEnabled = feat.premium_enabled;

    // Check subscription status (Rule 7)
    if (sub.status === 'SUSPENDED' || sub.status === 'CANCELLED' || sub.status === 'EXPIRED') {
      return {
        allowed: false,
        reason: `Your pharmacy subscription is currently ${sub.status}. Please renew your plan to restore full operations.`,
        current_plan: activePlan,
        required_plan: feat.required_plan,
        feature_name: feat.feature_name,
        benefits: feat.benefits,
        monthly_price_kes: this.packages[feat.required_plan].monthly_price_kes,
      };
    }

    if (!isPlanEnabled) {
      const requiredPlan = feat.required_plan;
      const price = this.packages[requiredPlan].monthly_price_kes;
      return {
        allowed: false,
        reason: `${feat.feature_name} is available on AfyaCare ${requiredPlan.toUpperCase()} (KES ${price.toLocaleString()}/mo).`,
        current_plan: activePlan,
        required_plan: requiredPlan,
        feature_name: feat.feature_name,
        benefits: feat.benefits,
        monthly_price_kes: price,
      };
    }

    return {
      allowed: true,
      current_plan: activePlan,
      required_plan: feat.required_plan,
      feature_name: feat.feature_name,
      benefits: feat.benefits,
      monthly_price_kes: this.packages[feat.required_plan].monthly_price_kes,
    };
  }

  // Usage Metering & Limit Checks (Rule 11)
  checkUsageLimit(
    tenantId: string,
    metric: 'staff_users' | 'branches' | 'patient_records' | 'sms' | 'whatsapp' | 'voice'
  ): {
    allowed: boolean;
    current: number;
    limit: number;
    remaining: number;
    usage_pct: number;
    status: 'ok' | 'warning_80' | 'critical_90' | 'exceeded_100';
    message: string;
  } {
    const sub = this.getSubscription(tenantId);
    const limits = sub.limits;
    const usage = sub.usage;

    let current = 0;
    let limit = 0;

    switch (metric) {
      case 'staff_users':
        current = usage.staff_users_count;
        limit = limits.max_staff_users;
        break;
      case 'branches':
        current = usage.branches_count;
        limit = limits.max_branches;
        break;
      case 'patient_records':
        current = usage.patient_records_count;
        limit = limits.max_patient_records;
        break;
      case 'sms':
        current = usage.sms_sent_this_month;
        limit = limits.sms_monthly_allowance;
        break;
      case 'whatsapp':
        current = usage.whatsapp_sent_this_month;
        limit = limits.whatsapp_monthly_allowance;
        break;
      case 'voice':
        current = usage.voice_minutes_this_month;
        limit = limits.voice_monthly_minutes;
        break;
    }

    // Unlimited handling (-1)
    if (limit === -1) {
      return {
        allowed: true,
        current,
        limit: 999999,
        remaining: 999999,
        usage_pct: 0,
        status: 'ok',
        message: 'Unlimited allocation under fair-use enterprise policy.',
      };
    }

    const remaining = Math.max(0, limit - current);
    const usage_pct = limit > 0 ? Math.round((current / limit) * 100) : 100;

    let status: 'ok' | 'warning_80' | 'critical_90' | 'exceeded_100' = 'ok';
    let message = `${current} / ${limit} (${remaining} remaining)`;

    if (usage_pct >= 100) {
      status = 'exceeded_100';
      message = `Usage limit reached (100%). Upgrade plan or purchase add-on to continue adding ${metric}.`;
    } else if (usage_pct >= 90) {
      status = 'critical_90';
      message = `Critical usage warning: ${usage_pct}% of your monthly ${metric} allowance has been consumed.`;
    } else if (usage_pct >= 80) {
      status = 'warning_80';
      message = `Usage notice: ${usage_pct}% of ${metric} allowance used.`;
    }

    return {
      allowed: current < limit,
      current,
      limit,
      remaining,
      usage_pct,
      status,
      message,
    };
  }

  // Normalizes any plan representation (e.g. starter, growth, pro, enterprise) to supported SubscriptionTier
  public normalizePlan(plan?: string | null): SubscriptionTier {
    if (!plan) return 'standard';
    const p = String(plan).toLowerCase().trim();
    if (p === 'basic' || p === 'starter') return 'basic';
    if (p === 'premium' || p === 'pro' || p === 'enterprise') return 'premium';
    return 'standard'; // 'standard', 'growth', or default
  }

  // Update Plan (Upgrade / Downgrade) with Safe Data Retention (Rule 8)
  changePlan(
    tenantId: string,
    newPlan: string,
    reason?: string
  ): {
    success: boolean;
    previous_plan: SubscriptionTier;
    new_plan: SubscriptionTier;
    subscription: TenantSubscription;
    note: string;
  } {
    const normalizedPlan = this.normalizePlan(newPlan);
    const sub = this.getSubscription(tenantId);
    const previousPlan = sub.plan || 'standard';
    const pkg = this.packages[normalizedPlan] || this.packages.standard;

    sub.plan = normalizedPlan;
    sub.monthly_fee_kes = pkg.monthly_price_kes;
    sub.limits = { ...pkg.limits };
    sub.total_monthly_bill_kes = pkg.monthly_price_kes + (sub.communication_cost_kes || 0) + (sub.overage_cost_kes || 0);

    let note = `Plan changed from ${previousPlan.toUpperCase()} to ${normalizedPlan.toUpperCase()}.`;
    if (normalizedPlan === 'basic' && previousPlan !== 'basic') {
      note += ' Downgrade note: All existing chronic care and patient records are permanently preserved and retained in read-only mode.';
    }

    return {
      success: true,
      previous_plan: previousPlan,
      new_plan: normalizedPlan,
      subscription: sub,
      note,
    };
  }

  // Set Demo Mode Plan for Sales Staff (Rule 16)
  setDemoPlan(tenantId: string, plan: SubscriptionTier | null): TenantSubscription {
    const sub = this.getSubscription(tenantId);
    if (!plan) {
      sub.demo_mode = false;
      sub.demo_plan = undefined;
    } else {
      sub.demo_mode = true;
      sub.demo_plan = plan;
    }
    return sub;
  }

  // Record usage count
  recordUsage(tenantId: string, metric: string, count = 1): void {
    const sub = this.getSubscription(tenantId);
    if (metric === 'sms') sub.usage.sms_sent_this_month += count;
    else if (metric === 'whatsapp') sub.usage.whatsapp_sent_this_month += count;
    else if (metric === 'voice') sub.usage.voice_minutes_this_month += count;
    else if (metric === 'campaigns') sub.usage.campaigns_sent_this_month += count;
    else if (metric === 'api') sub.usage.api_calls_this_month += count;
    else if (metric === 'patient') sub.usage.patient_records_count += count;
  }
}

export const entitlementEngine = new FeatureEntitlementEngine();
