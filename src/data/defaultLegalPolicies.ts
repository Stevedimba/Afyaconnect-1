import {
  ComplianceSettings,
  LegalDocumentSlug,
  LegalDocumentSummary,
  LegalDocumentVersion,
  LegalPolicySection,
} from '../types';
import {
  DATA_PROTECTION_DOCUMENT_SUMMARIES,
  DATA_PROTECTION_DOCUMENT_VERSIONS,
} from './defaultDataProtectionConfig';

export const DEFAULT_COMPLIANCE_SETTINGS: ComplianceSettings = {
  id: 'compliance-settings-global',
  registered_legal_entity: '[Insert registered legal entity — e.g. Klinik Telehealth Limited]',
  registered_office_address: '[Insert registered physical office address in Kenya]',
  dpo_name_or_title: '[Insert Data Protection Officer name / office]',
  dpo_email: '[Insert DPO email address]',
  dpo_phone: '[Insert DPO telephone number]',
  support_email: 'support@klinik.co.ke',
  support_phone: '+254 756 522 131',
  website_url: 'www.klinik.co.ke',
  odpc_registration_status: '[Pending SuperAdmin verification of ODPC registration status]',
  odpc_registration_reference: '[Insert ODPC registration certificate reference]',
  ppb_regulatory_status: '[Pending SuperAdmin verification of regulatory status / partner premise licenses]',
  ppb_reference: '[Insert verified regulatory reference if applicable]',
  updated_at: '2026-11-12T00:00:00.000Z',
};

export const PRIVACY_POLICY_SECTIONS: LegalPolicySection[] = [
  {
    id: 'pp-1',
    number: '1',
    title: 'Introduction & Contracting Entity',
    content:
      'Welcome to AfyaConnect, a healthcare technology and multi-seller digital health marketplace operated by Klinik Telehealth Limited ("Klinik", "we", "our", or "us"). AfyaConnect connects patients and customers with independent licensed pharmacies, hospitals, clinics, qualified healthcare professionals, counsellors, and delivery partners across Kenya. We process personal and sensitive health data in accordance with the Constitution of Kenya (Article 31), the Data Protection Act, 2019, the Data Protection (General) Regulations, 2021, the Health Act, 2017, the Pharmacy and Poisons Act (Cap. 244), and applicable ODPC guidance. Depending on the service: Klinik Telehealth Limited acts as Data Controller for your platform account, security, support, and platform service fee invoicing; your chosen Healthcare Provider acts as independent Data Controller for clinical assessments, diagnoses, prescriptions, and treatment; and Klinik processes clinical workspace records strictly under the executed Provider Data Processing Agreement (DPA). See also the layered AfyaConnect Patient Privacy Notice.',
  },
  {
    id: 'pp-2',
    number: '2',
    title: 'Information We Collect',
    content:
      'Depending on how you use AfyaConnect, we collect the following categories of personal and health information:',
    subsections: [
      {
        subtitle: 'A. Personal & Identity Information',
        content: 'Identity and delivery contact details supplied during registration or ordering:',
        bullets: [
          'Full name, phone number (+254), email address, date of birth, and gender.',
          'Delivery addresses, county, town/estate, landmark, and GPS coordinates.',
          'National ID, passport number, or SHA/NHIF/insurance details where required for verification or pharmacy self-collection.',
          'Emergency contact or authorised dependant/caregiver details where supplied by you.',
        ],
      },
      {
        subtitle: 'B. Sensitive Personal Data (Health & Clinical Information)',
        content: 'Health data is treated as sensitive personal data under the Data Protection Act, 2019:',
        bullets: [
          'Uploaded medical prescriptions (images or PDF documents), prescriber details, and dosage notes.',
          'Allergies, chronic conditions, medical history, vitals logs, and pharmacist-patient clarification messages.',
          'Telehealth consultation bookings, records, and medication adherence reminders.',
        ],
      },
      {
        subtitle: 'C. Transaction & Payment Information',
        content: 'Billing and settlement records necessary to process orders:',
        bullets: [
          'Order totals, itemised product fees, courier delivery fees, platform service fees, and payment channel used.',
          'M-Pesa confirmation codes, SasaPay/gateway references, or bank transfer references.',
          'SECURITY NOTICE: AfyaConnect and Klinik will NEVER ask for your M-Pesa PIN, OTP secret for bank authorisation, or online banking password.',
        ],
      },
      {
        subtitle: 'D. Technical & Usage Information',
        content: 'Security, anti-fraud, and operational telemetry:',
        bullets: [
          'IP address, browser type, device metadata, session identifiers, login audit timestamps, and consent acceptance timestamps.',
        ],
      },
    ],
  },
  {
    id: 'pp-3',
    number: '3',
    title: 'How We Use Your Information',
    content:
      'We process your personal and sensitive health data solely for lawful, specific, and healthcare-relevant purposes. We never sell or rent your personal or medical data to third parties or advertisers.',
    bullets: [
      'Creating and authenticating your AfyaConnect Customer/Patient account securely.',
      'Routing uploaded prescriptions and orders to your selected licensed pharmacy for clinical verification and itemised quotation.',
      'Enabling two-way pharmacist-patient clinical clarifications and dispensing safety checks.',
      'Facilitating medicine delivery coordination, single-use handover OTP verification, or verified counter pickup.',
      'Processing payments, generating official receipts, and administering eligible cancellations, returns, and refunds.',
      'Sending transactional notifications about orders, prescriptions, security alerts, and updates to legal terms.',
      'Sending promotional or preventive health marketing messages ONLY where you have given separate, optional opt-in consent (which you may withdraw at any time).',
      'Maintaining clinical, financial, tax, and audit records required under Kenyan pharmacy, health, and data protection laws.',
    ],
  },
  {
    id: 'pp-4',
    number: '4',
    title: 'Sharing of Information & Strict Privacy Boundaries',
    content:
      'Access to your information is strictly governed by purpose limitation and role-based access control (RBAC):',
    subsections: [
      {
        subtitle: 'A. Participating Licensed Pharmacies',
        content:
          'When you submit a prescription or place an order with a specific pharmacy, only that authorised facility accesses your order details, uploaded prescription, allergy profile, and clarification thread to dispense safely.',
      },
      {
        subtitle: 'B. Qualified Healthcare Professionals',
        content:
          'When you book a consultation or authorise record sharing, the chosen clinician accesses only the information required for your care.',
      },
      {
        subtitle: 'C. Delivery & Fleet Partners (No Clinical Access)',
        content:
          'Fleet partners and riders NEVER receive unrestricted access to your prescriptions, diagnoses, allergies, or medical histories. Couriers receive strictly the pickup pharmacy, recipient name/phone, delivery address/coordinates, order reference code, and single-use handover verification OTP.',
      },
      {
        subtitle: 'D. Payment, Technology & Regulatory Authorities',
        content:
          'Limited payment metadata is shared with licensed payment processors (e.g., Safaricom M-Pesa / SasaPay / banking partners). Disclosures to Kenyan regulators (such as the Pharmacy and Poisons Board or Office of the Data Protection Commissioner) occur only as required by lawful statutory obligation.',
      },
    ],
  },
  {
    id: 'pp-5',
    number: '5',
    title: 'Customer Consent (Unbundled, Specific, Granular & Withdrawable)',
    content:
      'Your consent on AfyaConnect is never bundled or coerced. Acceptance of the Terms of Service and Privacy notices is strictly separated from: (a) Optional Marketing Communications (per-channel SMS, Email, and WhatsApp preferences, unticked by default); and (b) Optional Research & Product Improvement Consent (explicitly distinguishing strictly anonymised/aggregated operational analytics from pseudonymised quality audits; identifiable health data and consultation audio transcripts are NEVER used to train external AI models without separate explicit consent and a verified lawful basis). You may withdraw optional consent at any time via My Profile → Privacy & Data Rights or by contacting our DPO/Support team.',
  },
  {
    id: 'pp-6',
    number: '6',
    title: 'Protection of Health Information',
    content:
      'Klinik implements organisational and technical safeguards appropriate for sensitive health data:',
    bullets: [
      'Strict portal login separation across Facility Staff, Customers/Patients, and Fleet Couriers.',
      'Multi-tenant pharmacy isolation preventing one facility from viewing another facility’s prescriptions or patient records.',
      'HTTPS/TLS encrypted transport, signed private document access, MIME/extension upload validation, and no-store cache headers on protected health endpoints.',
      'Tamper-evident security and clinical audit logging for access attempts, policy changes, and dispensations.',
    ],
  },
  {
    id: 'pp-7',
    number: '7',
    title: 'Data Storage & Cross-Border Transfers',
    content:
      'Personal and health data may be processed on secure cloud infrastructure operated by vetted technology providers. Where cross-border transfers occur outside Kenya, Klinik applies safeguards consistent with Section 48 of the Data Protection Act, 2019, including contractual data protection obligations and encryption controls.',
  },
  {
    id: 'pp-8',
    number: '8',
    title: 'Data Retention',
    content:
      'We retain personal, clinical, prescription, payment, consent, and audit records only for as long as necessary to fulfil the purposes outlined in this Policy or to comply with Kenyan statutory retention obligations (including Pharmacy and Poisons Board dispensing record retention, Kenya Revenue Authority tax record retention, and Data Protection Act accountability requirements). Account closure does not automatically erase statutory clinical, tax, or fraud-prevention records that must legally be retained.',
  },
  {
    id: 'pp-9',
    number: '9',
    title: 'Your Data Protection Rights (Kenya Data Protection Act, 2019)',
    content:
      'Subject to applicable statutory exceptions and identity verification, you have the right to:',
    bullets: [
      'Be informed of the use to which your personal data is put.',
      'Access personal data in our custody and obtain copies or portable exports where applicable.',
      'Request correction or rectification of false, inaccurate, or misleading personal data.',
      'Request deletion or erasure of personal data where no lawful retention obligation requires continued holding.',
      'Object to or restrict processing in specified circumstances, and withdraw consent at any time.',
      'Lodge a privacy complaint with Klinik’s DPO or with the Office of the Data Protection Commissioner (www.odpc.go.ke).',
    ],
  },
  {
    id: 'pp-10',
    number: '10',
    title: 'Children & Dependent Accounts',
    content:
      'AfyaConnect accounts may only be registered by adults aged 18 years or above. Parents or lawful guardians may manage dependant profiles for minors only with verified guardian authority.',
  },
  {
    id: 'pp-11',
    number: '11',
    title: 'Cookies & Session Security',
    content:
      'We use essential session storage and security tokens strictly to keep you signed in securely and preserve portal isolation. We do not deploy third-party advertising trackers inside protected clinical workflows.',
  },
  {
    id: 'pp-12',
    number: '12',
    title: 'Personal Data Breaches',
    content:
      'In the event of a notifiable personal data breach likely to result in real risk of harm to data subjects, Klinik will investigate immediately, take containment steps, notify affected users without undue delay, and report to the ODPC in accordance with Section 43 of the Data Protection Act, 2019.',
  },
  {
    id: 'pp-13',
    number: '13',
    title: 'Changes to This Privacy Policy',
    content:
      'Whenever we publish material changes to this Privacy Policy, we will update the version number and Last Updated date, preserve archived version history, notify active users in-app, and prompt for renewed acknowledgement where legally required.',
  },
  {
    id: 'pp-14',
    number: '14',
    title: 'Contact & Data Protection Officer Details',
    content:
      'For any privacy questions, Data Subject Rights requests, or security concerns, contact: {{registered_legal_entity}}, Office: {{registered_office_address}}, DPO: {{dpo_name_or_title}} ({{dpo_email}} / {{dpo_phone}}), Customer Support: {{support_email}} / {{support_phone}}, Website: {{website_url}}. Regulator: Office of the Data Protection Commissioner (www.odpc.go.ke).',
  },
];

export const TERMS_OF_SERVICE_SECTIONS: LegalPolicySection[] = [
  {
    id: 'tos-1',
    number: '1',
    title: 'Introduction & Acceptance',
    content:
      'These Terms of Service ("Terms") govern your access to and use of the AfyaConnect platform operated by {{registered_legal_entity}} ("Klinik", "we", "us"). Registered Office: {{registered_office_address}}. By registering an account, uploading a prescription, placing an order, or completing checkout on AfyaConnect, you agree to be bound by these Terms.',
  },
  {
    id: 'tos-2',
    number: '2',
    title: 'Platform Operating Model, Multi-Seller Contracting & Allocation of Responsibilities',
    content:
      'AfyaConnect is a healthcare marketplace operated by Klinik Telehealth Limited. Klinik does not directly practise medicine or dispense pharmaceuticals. Your contract for clinical care or medicine supply is directly with the independent licensed Healthcare Provider identified on your booking receipt and provider eTIMS tax invoice; Klinik contracts with you for platform booking, payment coordination, and matching services (covered by Klinik’s separate platform fee invoice). Four distinct roles apply: (a) Klinik Telehealth Limited operates the marketplace platform, security controls, and platform billing; (b) Participating Licensed Pharmacies verify prescriptions, supply products, and handle pharmacy-level clinical care; (c) Independent Healthcare Professionals & Counsellors conduct consultations and issue clinical guidance; and (d) Contracted Delivery Partners transport sealed parcels without clinical record access. IMPORTANT BALANCED RESPONSIBILITY CLAUSE: These operational allocations do not exclude, waive, or limit any independent statutory responsibility under Kenyan law, and personal data protection is further governed by the AfyaConnect Privacy Policy and Patient Privacy Notice.',
  },
  {
    id: 'tos-3',
    number: '3',
    title: 'Eligibility, Minors & Customer Accounts',
    content:
      'Adult registration is available to individuals aged 18 years or above. Where care or dependant profiles involve minors under 18 years of age, verified parent or lawful guardian authorisation (and clinical/legal safeguarding review where applicable) is required in accordance with Section 33 of the Kenya Data Protection Act, 2019. You are responsible for safeguarding your login credentials and OTP codes. Facility staff and courier credentials are strictly separated from Customer accounts.',
  },
  {
    id: 'tos-4',
    number: '4',
    title: 'Pharmacy Orders & Clarifications',
    content:
      'Submitting a prescription or placing an OTC order does NOT automatically constitute binding acceptance. Your order or prescription ticket is accepted only when the selected licensed pharmacy verifies stock/clinical appropriateness, issues any required quotation, and confirms payment verification. You may view pharmacist clarification requests directly within your order or ticket, reply in writing, upload supporting documents, and track all two-way timestamps.',
  },
  {
    id: 'tos-5',
    number: '5',
    title: 'Prescription Medicines & Pharmacist Clinical Discretion',
    content:
      'Prescription-only medicines (POM) require a valid prescription issued by a qualified, registered practitioner. The professional clinical judgment of the dispensing pharmacist ALWAYS overrides automated platform workflows, customer preferences, or promotional pricing. A pharmacist may request clarification, recommend a generic equivalent with your consent, refuse an invalid/expired/unsafe script, or place suspect stock under quarantine.',
  },
  {
    id: 'tos-6',
    number: '6',
    title: 'Product Availability & Pricing Transparency',
    content:
      'Prices displayed on AfyaConnect are stated in Kenya Shillings (KES) and itemise: (1) Product fees set by the supplying pharmacy; (2) Delivery fees payable for courier dispatch (where delivery is chosen); and (3) The AfyaConnect platform service fee (KES 30 where applicable). Prices on prescription quotations are valid until the stated expiry window.',
  },
  {
    id: 'tos-7',
    number: '7',
    title: 'Payments & Independent Payment Verification',
    content:
      'AfyaConnect supports two distinct settlement models depending on the transaction flow:',
    subsections: [
      {
        subtitle: 'A. Direct Pharmacy Payment (Paybill / Buy Goods)',
        content:
          'Where payment is remitted directly to a participating pharmacy’s M-Pesa Paybill or Buy Goods Till, the pharmacy directly receives those funds and retains responsibility for confirming receipt and executing any direct refund.',
      },
      {
        subtitle: 'B. Klinik Payment Collection (M-Pesa STK Push / SasaPay / Bank)',
        content:
          'Where payment is collected via Klinik’s designated M-Pesa Paybill (756756), SasaPay gateway, or designated DTB Bank settlement account, Klinik reconciles the funds in accordance with platform settlement rules.',
      },
      {
        subtitle: 'C. Independent Verification Rule',
        content:
          'Orders are never marked PAID solely on the basis of an unverified customer-typed reference number without transaction verification. Never share your M-Pesa PIN or banking passwords with any pharmacy, rider, or support agent.',
      },
    ],
  },
  {
    id: 'tos-8',
    number: '8',
    title: 'Delivery, Handover & Courier Responsibilities',
    content:
      'Customers must inspect sealed deliveries upon arrival. Handover requires presenting the single-use 6-digit Customer Delivery OTP to the rider (or valid National ID / Passport plus pickup PIN for counter self-collection). If a package is damaged, tampered with, wrong, or delayed, report the issue immediately.',
  },
  {
    id: 'tos-9',
    number: '9',
    title: 'Pharmacy & Clinical Communication',
    content:
      'All order-related clarifications and return communications should use AfyaConnect’s logged conversation threads so a complete clinical and consumer-protection audit trail is maintained.',
  },
  {
    id: 'tos-10',
    number: '10',
    title: 'Healthcare Services Disclaimer',
    content:
      'AfyaConnect is NOT an emergency medical service. If you experience a life-threatening emergency, call 999 / 112 or proceed immediately to the nearest emergency hospital. Telehealth consultations do not replace emergency trauma or urgent in-person care.',
  },
  {
    id: 'tos-11',
    number: '11',
    title: 'Cancellations, Returns & Refunds',
    content:
      'Order cancellations, product quality complaints, returns, and refunds are governed by the AfyaConnect Return, Cancellation and Refund Policy (/return-refund-policy) as well as mandatory protections under the Consumer Protection Act, 2012 of Kenya.',
  },
  {
    id: 'tos-12',
    number: '12',
    title: 'Customer Responsibilities',
    content:
      'You agree to provide truthful health, allergy, age, and prescription details; avoid duplicate fraudulent claims or chargeback abuse; and treat pharmacy staff and delivery personnel respectfully.',
  },
  {
    id: 'tos-13',
    number: '13',
    title: 'Pharmacy Partner Responsibilities',
    content:
      'Each participating pharmacy warrants that it holds a valid Pharmacy and Poisons Board premise licence, operates under a licensed Superintendent Pharmacist, supplies genuine non-expired medicines, quarantines suspect batches immediately upon quality complaints, and honours verified refunds.',
  },
  {
    id: 'tos-14',
    number: '14',
    title: 'Delivery Partner Responsibilities',
    content:
      'Fleet partners and riders must maintain seal integrity, protect confidential package handling without opening medicines, verify handover OTPs honestly, and promptly log any delivery exception or incident.',
  },
  {
    id: 'tos-15',
    number: '15',
    title: 'Suspension & Account Termination',
    content:
      'Klinik may suspend or restrict accounts involved in forged prescriptions, payment fraud, safety violations, expired pharmacy licences, or material breach of these Terms, subject to preservation of lawful audit records.',
  },
  {
    id: 'tos-16',
    number: '16',
    title: 'Limitation of Liability (Statutory Rights Preserved)',
    content:
      'Nothing in these Terms limits or excludes any liability that cannot lawfully be limited or excluded under Kenyan law, including statutory consumer rights, liability for death or personal injury caused by negligence, or statutory data protection obligations.',
  },
  {
    id: 'tos-17',
    number: '17',
    title: 'Intellectual Property',
    content:
      'The AfyaConnect and Klinik trademarks, platform software, user interfaces, and workflows remain the intellectual property of {{registered_legal_entity}} or its licensors.',
  },
  {
    id: 'tos-18',
    number: '18',
    title: 'Complaints & Dispute Resolution',
    content:
      'Complaints may be raised through the Customer Orders Return/Complaint portal or via {{support_email}} / {{support_phone}}. Unresolved complaints may be escalated to Klinik Compliance SuperAdmin review or referred to relevant Kenyan statutory bodies.',
  },
  {
    id: 'tos-19',
    number: '19',
    title: 'Governing Law & Jurisdiction',
    content:
      'These Terms are governed by and construed in accordance with the laws of the Republic of Kenya, and disputes are subject to the competent courts and tribunals of Kenya.',
  },
  {
    id: 'tos-20',
    number: '20',
    title: 'Contact Information',
    content:
      'Operator: {{registered_legal_entity}} • Address: {{registered_office_address}} • Support Email: {{support_email}} • Phone: {{support_phone}} • Web: {{website_url}}.',
  },
];

export const RETURN_REFUND_POLICY_SECTIONS: LegalPolicySection[] = [
  {
    id: 'rr-1',
    number: '1',
    title: 'Introduction & Purpose',
    content:
      'This Return, Cancellation and Refund Policy explains how customers on AfyaConnect (operated by {{registered_legal_entity}}) may cancel orders, report medication or product quality concerns, request returns, and receive refunds. It operates alongside our Terms of Service and Kenya’s Consumer Protection Act, 2012, Pharmacy and Poisons Act (Cap. 244), and Data Protection Act, 2019.',
  },
  {
    id: 'rr-2',
    number: '2',
    title: 'General Return Principles for Medicines & Health Products',
    content:
      'Because medicines are temperature-sensitive and safety-regulated health products, opened or returned pharmaceuticals generally cannot be resold to other patients. Affected or suspected defective stock returned under a quality complaint is immediately placed in quarantine and never returned to active inventory.',
  },
  {
    id: 'rr-3',
    number: '3',
    title: 'Eligible Return & Complaint Categories',
    content:
      'You are entitled to submit a return, replacement, or refund request for any of the following reasons:',
    bullets: [
      'A. Incorrect Product: Wrong medicine, strength, dosage form, pack size, or item delivered compared to the confirmed order/prescription.',
      'B. Damaged Product: Broken bottles, crushed packaging, breached blister seals, or heat/water damage prior to or during delivery.',
      'C. Expired or Defective Product: Products past expiry date at delivery, faulty medical devices/inhalers, or compromised efficacy/integrity.',
      'D. Incomplete Order / Missing Items: Paid items missing from the delivered parcel.',
      'E. Suspected Counterfeit or Unsafe Medicine: Any medicine exhibiting suspicious labelling, unusual appearance, broken security seal, or safety defect (triggers immediate pharmacy & SuperAdmin quarantine alert).',
    ],
  },
  {
    id: 'rr-4',
    number: '4',
    title: 'Non-Returnable Items & Statutory Consumer Rights Preservation',
    content:
      'Change-of-mind returns cannot be accepted once prescription medicines or sealed sterile consumables have been dispatched and handed over in good condition. CRITICAL STATUTORY PRESERVATION: Nothing in this Policy excludes or restricts your mandatory statutory rights under Kenyan consumer protection law if a product supplied is incorrect, defective, expired, tampered with, counterfeit, or unsafe.',
  },
  {
    id: 'rr-5',
    number: '5',
    title: 'Reporting Period (48-Hour Operational Standard)',
    content:
      'For fastest investigation, batch verification, and courier chain-of-custody review, please report delivery discrepancies, damage, or quality issues within 48 hours of delivery or pickup. NOTE: This 48-hour operational reporting window does NOT waive or extinguish your legal rights regarding latent defects, expired goods, or unsafe medicines discovered thereafter.',
  },
  {
    id: 'rr-6',
    number: '6',
    title: '4-Step Return & Complaint Process',
    content:
      'Every issue submitted through AfyaConnect follows a tracked, auditable workflow:',
    bullets: [
      'Step 1 — Submit Request: Open Orders → Select Order → "Request Return / Report Issue", pick category, describe issue, and attach clear photo evidence (package label, batch number, damage).',
      'Step 2 — Pharmacy Investigation & Quarantine: The dispensing pharmacy reviews within 24 hours; any product quality/expiry/counterfeit issue automatically locks the affected batch in Quarantine.',
      'Step 3 — Escalation (If Needed): If unresolved or rejected, customers or compliance officers may escalate the ticket to Klinik SuperAdmin Compliance Review.',
      'Step 4 — Resolution & Refund Settlement: Upon confirmation of replacement or refund approval, refund settlement proceeds strictly through the original payment channel.',
    ],
  },
  {
    id: 'rr-7',
    number: '7',
    title: 'Order Cancellation Rules',
    content:
      'Cancellation eligibility depends on order lifecycle stage:',
    bullets: [
      'Before Pharmacy Acceptance / Pre-Packing: Eligible for immediate cancellation and full refund of any verified payment.',
      'After Pharmacy Acceptance & Pre-Dispatch: Reviewed with the pharmacy; if dispensing/compounding has already begun, non-recoverable costs may be assessed fairly.',
      'After Dispatch (Out for Delivery): Order cannot be cancelled mid-transit as a change of mind; delivery exceptions or refused-delivery incidents must be logged with the courier and pharmacy.',
    ],
  },
  {
    id: 'rr-8',
    number: '8',
    title: 'Refund Processing Timeline & Channel Distinction',
    content:
      'Approved refunds are processed within 5 to 7 business days after the responsible party confirms the decision. Refunds are returned strictly via the original payment channel (cash refunds apply where legally due; optional store credit may only be offered where you voluntarily prefer it). DUAL PAYMENT RULE: (1) If you paid Klinik (SasaPay / Klinik Paybill 756756 / DTB), Klinik processes and confirms the refund transaction reference; (2) If you paid directly to a pharmacy’s own M-Pesa Paybill or Buy Goods Till, the receiving pharmacy is responsible for executing and confirming the direct M-Pesa reversal — Klinik does not falsely trigger gateway payouts for funds it never collected. No refund is marked COMPLETED until actual payout confirmation is recorded.',
  },
  {
    id: 'rr-9',
    number: '9',
    title: 'Delivery Fees',
    content:
      'Where an order fails or requires return due to pharmacy error, wrong/expired item, or courier mishandling, delivery fees are refunded or replacement delivery is arranged at no extra cost to you.',
  },
  {
    id: 'rr-10',
    number: '10',
    title: 'Telehealth Consultation & Digital Service Fees',
    content:
      'Once a clinical consultation or pharmacist verification service has been genuinely rendered, service fees are generally non-refundable unless the consultation failed due to clinician no-show or verified platform technical failure.',
  },
  {
    id: 'rr-11',
    number: '11',
    title: 'Pharmacy & Delivery Partner Accountability',
    content:
      'Pharmacies bear responsibility for stock authenticity, expiry accuracy, and proper dispensing. Fleet partners bear accountability for transit seal integrity, timely delivery, and accurate handover OTP verification.',
  },
  {
    id: 'rr-12',
    number: '12',
    title: 'Refund Abuse & Fraud Prevention',
    content:
      'Duplicate refund claims, doctored evidence photos, or false non-delivery allegations (where verified OTP/ID handover proof exists) are flagged for compliance investigation and may result in account suspension.',
  },
  {
    id: 'rr-13',
    number: '13',
    title: 'Customer Support',
    content:
      'Need assistance with a return, cancellation, or quality incident? Email {{support_email}}, call {{support_phone}}, or submit a tracked ticket in your Orders dashboard.',
  },
  {
    id: 'rr-14',
    number: '14',
    title: 'Updates to This Policy',
    content:
      'Material updates are published with new version identifiers and historical archive access while preserving all statutory customer rights in force at the time of transaction.',
  },
];

export const FACILITY_PARTNER_TERMS_PDF_URL =
  '/assets/aistudio/FACILITY___PHARMACY_PARTNER_TERMS_OF_SERVICE_f2bc5ed2.pdf';

export const FACILITY_PRIVACY_POLICY_PDF_URL =
  '/assets/aistudio/FACILITY_PRIVACY_POLICY_AND_DATA_PROTECTION_NOTICE_3242d78a.pdf';

export const SCHEDULE1_FACILITY_CATEGORIES: string[] = [
  'Retail Pharmacy',
  'Hospital',
  'Medical Clinic',
  'Independent Medical Practitioner',
  'Professional or Multi-Professional Centre',
  'Counselling and Therapy Centre',
  'Diagnostic Laboratory',
  'Nutrition and Wellness Centre',
  'Other approved healthcare service provider',
];

export const FACILITY_PARTNER_TERMS_SECTIONS: LegalPolicySection[] = [
  {
    id: 'fpt-1',
    number: '1',
    title: 'Introduction and Contractual Relationship',
    content:
      'These Facility and Pharmacy Partner Terms of Service ("Agreement") constitute a legally binding agreement between the entity applying to use AfyaConnect ("Facility", "Partner", "you" or "your") and Klinik Telehealth Limited ("Klinik", "AfyaConnect", "we", "us" or "our"). AfyaConnect is a technology-enabled healthcare access, telehealth, pharmacy management and service coordination platform that connects patients, healthcare professionals, pharmacies, healthcare facilities and other authorised service providers. Jurisdiction: Republic of Kenya.',
    bullets: [
      'Pharmacy management and inventory administration.',
      'Prescription submission, review and quotation.',
      'Medicine ordering and fulfilment coordination.',
      'Patient registration and communication.',
      'Doctor and clinical practitioner consultations.',
      'Counselling and therapy services.',
      'Appointment and consultation management.',
      'Laboratory and diagnostic service coordination.',
      'Patient records and clinical information management.',
      'Payment processing, reconciliation and settlement.',
      'Delivery and logistics coordination.',
      'Reporting, analytics and facility management.',
      'By registering, signing electronically or selecting "I Agree and Accept", the Facility confirms that it has read, understood and agreed to these Terms.',
    ],
  },
  {
    id: 'fpt-2',
    number: '2',
    title: 'Definitions',
    content: 'For purposes of this Agreement:',
    bullets: [
      'AfyaConnect: The digital platform, websites, applications, dashboards, APIs and associated services operated by Klinik.',
      'Facility: A pharmacy, hospital, clinic, medical centre, diagnostic laboratory, counselling centre, nutrition centre, independent professional practice or other approved healthcare organisation.',
      'Partner: A facility or professional organisation approved to offer services through AfyaConnect.',
      'Patient/Customer: An individual accessing healthcare services, purchasing products or interacting with a Partner through the platform.',
      'Authorised User: An employee, practitioner, pharmacist, administrator or representative granted access to a Facility account.',
      'Clinical Data: Patient medical records, prescriptions, diagnoses, consultations, laboratory results, treatment information and other health-related information.',
      'Prescription Ticket: A customer-submitted prescription requiring review, verification, pricing, stock confirmation or fulfilment by an authorised pharmacy.',
      'Transaction: A payment, purchase, consultation, service request, refund or other financial activity conducted through AfyaConnect.',
      'Partner Fees: Agreed commissions, subscription charges, transaction fees or other commercial charges payable to Klinik.',
    ],
  },
  {
    id: 'fpt-3',
    number: '3',
    title: 'Eligibility and Facility Registration',
    content:
      '3.1. Only legally established and appropriately licensed businesses, facilities and professionals may apply for Partner status. 3.2. The applicant must provide accurate and verifiable information, including where applicable:',
    bullets: [
      'Certificate of incorporation or business registration.',
      'KRA PIN certificate.',
      'Valid county business permit.',
      'Relevant professional and facility licences.',
      'Regulatory registration certificates.',
      'Physical facility address and contact information.',
      'Bank or approved mobile money settlement details.',
      'Names and identification details of directors, proprietors or authorised representatives where legally required.',
      'Details of the responsible professional or facility superintendent.',
      'Professional indemnity or other relevant insurance evidence where applicable.',
      '3.3. Pharmacy applicants must provide valid Pharmacy and Poisons Board premises licensing documentation and details of the registered superintendent.',
      '3.4. Professional facilities must provide applicable registrations and practising licences for their practitioners, including the relevant professional regulatory body.',
      '3.5. Klinik may request additional documentation for verification and regulatory compliance.',
      '3.6. Submission of an application does not guarantee approval or activation.',
      '3.7. Klinik reserves the right to reject, defer or suspend an application where documents are incomplete, misleading, expired or unverifiable.',
      '3.8. A Partner shall immediately notify Klinik of any change in ownership, management, professional superintendent, licensing status, physical location or other material registration information.',
    ],
  },
  {
    id: 'fpt-4',
    number: '4',
    title: 'Facility Approval and Activation',
    content:
      '4.1. Every Facility application shall undergo administrative and regulatory verification. 4.2. Approval may include:',
    bullets: [
      'Verification of business registration.',
      'Verification of regulatory licences.',
      'Practitioner credential verification.',
      'Verification of settlement details.',
      'Review of facility operational information.',
      'Acceptance of the Terms of Service and Privacy Policy.',
      'Confirmation of applicable Digital Health Agency requirements.',
      '4.3. AfyaConnect may activate different functionalities according to the Facility\'s approved category and regulatory status.',
      '4.4. No Facility shall use AfyaConnect to deliver digital healthcare services where the required Digital Health Agency certification, facility go-live approval or other regulatory authorisation is absent.',
      '4.5. Klinik may periodically request updated licences and compliance documentation.',
      '4.6. Approval of a Facility profile must not be interpreted as an endorsement of the clinical quality of every service offered by that Facility.',
    ],
  },
  {
    id: 'fpt-5',
    number: '5',
    title: 'Independent Partner Status',
    content:
      '5.1. Each Facility operates as an independent business or professional practice. 5.2. Unless expressly agreed otherwise in writing, nothing in this Agreement establishes an employment relationship, a partnership or joint venture, an agency relationship, a clinical employer-employee relationship, or an exclusive distribution or supply relationship.',
    bullets: [
      '5.3. The Facility remains responsible for its employees, practitioners, professional conduct, operating costs, taxes, regulatory compliance and business obligations.',
      '5.4. Klinik does not automatically become the supplier of medicines, healthcare provider or employer of practitioners merely because services are listed or coordinated through AfyaConnect.',
      '5.5. The actual responsibilities of each party shall nevertheless be determined by the services it performs and applicable law, not merely by the description of the relationship in this Agreement.',
    ],
  },
  {
    id: 'fpt-6',
    number: '6',
    title: 'Facility Responsibilities',
    content: 'The Partner agrees to:',
    bullets: [
      '6.1. Maintain valid business and professional licences throughout its participation.',
      '6.2. Provide accurate information concerning its services, pricing, opening hours, location, staff and operational capacity.',
      '6.3. Employ appropriately qualified and authorised personnel.',
      '6.4. Maintain appropriate professional standards and patient-care procedures.',
      '6.5. Ensure all healthcare services are delivered by appropriately registered and licensed professionals.',
      '6.6. Maintain suitable premises, equipment, sanitation and operational safeguards.',
      '6.7. Comply with patient rights, informed consent, confidentiality and applicable professional standards.',
      '6.8. Ensure that only authorised personnel access the AfyaConnect system.',
      '6.9. Keep passwords, authentication credentials and account access information confidential.',
      '6.10. Immediately report suspected account compromise, unauthorised access or misuse.',
      '6.11. Respond to patient requests, appointments, prescription tickets and service enquiries within the operational service levels communicated by AfyaConnect.',
      '6.12. Avoid misleading advertising, false medical claims, discriminatory practices and fraudulent transactions.',
      '6.13. Maintain records necessary to demonstrate compliance with applicable legislation.',
      '6.14. Cooperate with reasonable compliance audits and investigations.',
    ],
  },
  {
    id: 'fpt-7',
    number: '7',
    title: 'Pharmacy-Specific Obligations',
    content: 'This section applies to all Partners registered under the Pharmacy category.',
    bullets: [
      '7.1. The Pharmacy shall maintain a current PPB-approved premises licence and appropriately qualified superintendent.',
      '7.2. The Pharmacy shall only list and supply medicines and health products lawfully authorised for sale in Kenya.',
      '7.3. The Pharmacy shall ensure that medicine listings contain accurate information, including product identity, strength, formulation, quantity, price and availability.',
      '7.4. The Pharmacy shall not advertise or supply counterfeit, expired, recalled, unauthorised or otherwise prohibited products.',
      '7.5. Prescription medicines shall only be supplied against valid prescriptions and subject to applicable legal and professional requirements.',
      '7.6. The Pharmacy shall independently assess prescription validity, appropriateness and fulfilment requirements before dispensing.',
      '7.7. AfyaConnect shall not be treated as a substitute for professional pharmaceutical judgement.',
      '7.8. The Pharmacy shall ensure that medicines are appropriately stored, handled, packaged and transported.',
      '7.9. Temperature-sensitive and other specially controlled products shall be handled according to applicable requirements.',
      '7.10. Products requiring special regulatory controls shall only be listed or supplied where the relevant legal permissions and platform controls permit.',
      '7.11. The Pharmacy shall promptly notify Klinik of medicine recalls, regulatory restrictions, stock discrepancies and safety concerns.',
      '7.12. The Pharmacy remains responsible for the accuracy of quotations, dispensing decisions, product quality and lawful supply.',
      '7.13. No substitution of a prescribed medicine shall be made except where legally permitted and appropriately authorised.',
      '7.14. Pharmacy personnel shall not use patient prescriptions or clinical records for unrelated marketing or commercial purposes.',
    ],
  },
  {
    id: 'fpt-8',
    number: '8',
    title: 'Professional Centre and Clinical Service Obligations',
    content:
      'This section applies to clinics, hospitals, doctors, clinical officers, counsellors, psychologists, nutrition professionals, laboratories and other approved healthcare providers.',
    bullets: [
      '8.1. The Facility shall ensure that all practitioners maintain current professional registration and practising licences.',
      '8.2. Practitioners shall operate within their authorised scope of practice.',
      '8.3. The Facility shall ensure that patients receive appropriate information before consultations and healthcare interventions.',
      '8.4. Informed consent shall be obtained where required.',
      '8.5. Teleconsultations shall be conducted using appropriate clinical judgement, professional standards and confidentiality safeguards.',
      '8.6. Where remote consultation is unsuitable, the practitioner shall recommend appropriate in-person assessment or referral.',
      '8.7. Clinical decisions shall remain the responsibility of the authorised healthcare professional.',
      '8.8. Clinical records shall be accurate, complete and maintained in accordance with applicable legal and professional requirements.',
      '8.9. Practitioners shall not share patient information with unauthorised personnel.',
      '8.10. Facilities shall have appropriate clinical escalation and emergency referral procedures.',
      '8.11. Laboratory and diagnostic facilities shall maintain applicable accreditation, licences, quality assurance and reporting requirements.',
      '8.12. Counselling and therapy facilities shall maintain appropriate confidentiality, safeguarding and professional supervision procedures.',
      '8.13. Services involving minors shall follow applicable consent, safeguarding and parental or guardian requirements.',
    ],
  },
  {
    id: 'fpt-9',
    number: '9',
    title: 'Prescription Ticket and Order Management',
    content:
      '9.1. AfyaConnect may provide a prescription ticket workflow through which customers submit prescriptions for pharmacy review and quotations. 9.2. Upon receipt of a ticket, the Pharmacy shall review the submitted prescription, verify its authenticity and validity, assess product availability, confirm quantities and pricing, identify any unavailable items, provide an itemised quotation, communicate any lawful alternatives where appropriate, and confirm acceptance or rejection of the order.',
    bullets: [
      '9.3. A quotation shall not constitute confirmation that a medicine has been dispensed.',
      '9.4. The Pharmacy shall only mark an order as dispensed or fulfilled once the relevant activity has actually occurred.',
      '9.5. Any discrepancy, cancellation, substitution or fulfilment issue shall be communicated promptly.',
      '9.6. Courier personnel shall only receive the minimum information required to fulfil delivery. Clinical diagnoses, prescription images and unnecessary patient information shall not be exposed through logistics dashboards.',
      '9.7. The Pharmacy remains accountable for dispensing and packaging, while the delivery provider remains accountable for its contracted transportation responsibilities.',
    ],
  },
  {
    id: 'fpt-10',
    number: '10',
    title: 'Commercial Terms, Subscriptions and Commissions',
    content:
      '10.1. The Partner agrees to pay the applicable subscription fees, transaction charges and commissions disclosed in its approved commercial package.',
    bullets: [
      '10.2. The applicable package shall be displayed in the Partner\'s account or commercial schedule.',
      '10.3. The Partner authorises Klinik to deduct agreed platform commissions and other properly disclosed charges from eligible transactions before settlement.',
      '10.4. Each transaction shall have an identifiable transaction reference and corresponding financial record.',
      '10.5. Settlement shall be made to the verified bank or approved mobile money account registered by the Partner.',
      '10.6. Settlement timelines, minimum withdrawal limits, transaction charges and applicable settlement conditions shall be specified in the relevant commercial schedule.',
      '10.7. Klinik may withhold or delay a disputed settlement where reasonably necessary to investigate suspected fraud, a reversal, a chargeback, a payment-provider dispute or a legal requirement. The Partner shall be informed of the reason and the matter reviewed promptly.',
      '10.8. No withdrawal shall be processed to an unverified third-party account.',
      '10.9. The Partner shall be responsible for applicable taxes arising from its own business activities and supplies.',
      '10.10. Klinik shall provide appropriate transaction statements and applicable platform fee records.',
      '10.11. Subscription upgrades shall follow the payment and approval process displayed on the platform.',
      '10.12. Subscription downgrades shall take effect according to the applicable billing-cycle policy.',
      '10.13. No new subscription fee or commission shall be introduced retrospectively.',
      '10.14. Changes to commercial fees shall be communicated in advance, with at least fifteen (15) days\' notice unless a different statutory requirement applies.',
    ],
  },
  {
    id: 'fpt-11',
    number: '11',
    title: 'Refunds, Cancellations and Transaction Disputes',
    content:
      '11.1. Partners shall cooperate in resolving customer complaints, payment disputes and refund requests.',
    bullets: [
      '11.2. Refunds shall be handled in accordance with applicable consumer protection legislation and the disclosed transaction terms.',
      '11.3. A Partner shall not refuse a legally required refund or remedy merely because a transaction was processed through AfyaConnect.',
      '11.4. Where an order is cancelled before fulfilment, the relevant parties shall cooperate to reverse or refund the applicable payment.',
      '11.5. Disputes concerning the quality, accuracy or lawful supply of a Partner\'s products or services shall be investigated with the Partner.',
      '11.6. Klinik may facilitate dispute resolution but shall not automatically assume the underlying clinical or supplier liability.',
      '11.7. All refunds, reversals and adjustments shall be recorded against the original transaction reference.',
    ],
  },
  {
    id: 'fpt-12',
    number: '12',
    title: 'Data Protection and Patient Confidentiality',
    content:
      '12.1. The Partner shall comply with the Data Protection Act, 2019, its subsidiary regulations and applicable healthcare confidentiality requirements. 12.2. Patient health information shall be treated as sensitive personal data. 12.3. The Partner shall only access patient information necessary for its authorised healthcare, dispensing, fulfilment or administrative functions.',
    bullets: [
      '12.4. The Partner shall not: sell patient data; disclose patient records without a lawful basis; use prescriptions for unrelated advertising; share patient information with unauthorised couriers or third parties; download or export patient records for unauthorised purposes; access another Facility\'s patient information; or use patient information for unrelated profiling or commercial exploitation.',
      '12.5. The Partner shall immediately report suspected data breaches or unauthorised disclosure to Klinik through the designated security reporting channel.',
      '12.6. The parties shall cooperate in investigating and responding to incidents in accordance with applicable law.',
      '12.7. Detailed processing responsibilities, retention periods, security obligations and data-subject rights are addressed in the AfyaConnect Privacy Policy and Data Processing Agreement.',
    ],
  },
  {
    id: 'fpt-13',
    number: '13',
    title: 'Information Security and User Access',
    content: '13.1. Every Facility shall maintain secure user accounts and appropriate internal access controls.',
    bullets: [
      '13.2. Staff access shall be based on job responsibilities and least-privilege principles.',
      '13.3. The Facility shall promptly disable accounts belonging to departed or unauthorised staff.',
      '13.4. Shared user credentials are prohibited.',
      '13.5. The Facility shall not attempt to bypass security controls, access restricted system functions or interfere with other accounts.',
      '13.6. Klinik may maintain access logs, audit trails, security monitoring and other safeguards.',
      '13.7. The Partner shall cooperate with security investigations and remediation activities.',
    ],
  },
  {
    id: 'fpt-14',
    number: '14',
    title: 'Platform Availability and Maintenance',
    content: '14.1. Klinik shall use reasonable efforts to maintain AfyaConnect availability and security.',
    bullets: [
      '14.2. Temporary interruptions may arise from maintenance, connectivity failures, cyber incidents, third-party services or circumstances beyond reasonable control.',
      '14.3. Klinik may undertake scheduled maintenance and shall provide reasonable advance notice where practicable.',
      '14.4. The platform shall not be represented as a replacement for emergency medical services.',
      '14.5. Partners shall maintain appropriate continuity arrangements for essential patient services.',
      '14.6. Klinik shall communicate material service disruptions through available notification channels.',
    ],
  },
  {
    id: 'fpt-15',
    number: '15',
    title: 'Prohibited Conduct',
    content: 'A Partner shall not:',
    bullets: [
      'Submit forged, misleading or expired licences.',
      'Impersonate a healthcare professional.',
      'Dispense medicines unlawfully.',
      'Facilitate fraudulent payments or transactions.',
      'Upload false prescriptions or records.',
      'Access another Partner\'s records without authorisation.',
      'Misuse patient information.',
      'Engage in bribery, corruption or fraudulent conduct.',
      'Manipulate platform reviews, orders or financial records.',
      'Use AfyaConnect for unlawful purposes.',
      'Circumvent platform payment or security controls.',
      'Misrepresent its relationship with Klinik.',
    ],
  },
  {
    id: 'fpt-16',
    number: '16',
    title: 'Intellectual Property',
    content:
      '16.1. AfyaConnect, its software, source code, platform design, trademarks, documentation and associated intellectual property remain the property of Klinik or its licensors.',
    bullets: [
      '16.2. The Partner receives a limited, non-exclusive, non-transferable and revocable right to use the platform during the contractual relationship.',
      '16.3. The Partner retains ownership of its trademarks, business information and independently created materials.',
      '16.4. Patient information and clinical records shall not be treated as Klinik\'s commercial property merely because they are stored or processed through AfyaConnect.',
      '16.5. Neither party may use the other\'s trademarks or branding without appropriate authorisation.',
    ],
  },
  {
    id: 'fpt-17',
    number: '17',
    title: 'Audits and Regulatory Cooperation',
    content: '17.1. Klinik may conduct reasonable compliance reviews relating to:',
    bullets: [
      'Facility registration and licensing; Professional credentials; Platform access and security; Prescription ticket handling; Transaction reconciliation; Patient data access; and Fulfilment and operational performance.',
      '17.2. The Partner shall cooperate with lawful regulatory requests and provide relevant evidence.',
      '17.3. Audits involving patient records shall follow appropriate privacy, confidentiality and minimum-access safeguards.',
      '17.4. Regulatory authorities retain their statutory oversight powers.',
    ],
  },
  {
    id: 'fpt-18',
    number: '18',
    title: 'Insurance and Professional Liability',
    content: '18.1. The Partner shall maintain insurance required by law and, where appropriate, professional indemnity and public liability coverage.',
    bullets: [
      '18.2. Each healthcare professional remains responsible for their own clinical decisions and professional conduct.',
      '18.3. Pharmacies remain responsible for their dispensing activities and the quality and lawful supply of their products.',
      '18.4. Klinik remains responsible for its own contractual and legal obligations, including those relating to its platform operations and data-processing activities.',
      '18.5. Nothing in this Agreement excludes liability for fraud, wilful misconduct, gross negligence, breach of confidentiality or any liability that cannot lawfully be excluded or limited.',
    ],
  },
  {
    id: 'fpt-19',
    number: '19',
    title: 'Indemnification',
    content: '19.1. Each party shall be responsible for losses arising from its own breach of this Agreement, negligence, unlawful conduct or infringement of third-party rights.',
    bullets: [
      '19.2. The Partner shall indemnify Klinik against third-party claims to the extent directly caused by the Partner\'s unlawful dispensing, professional misconduct, misrepresentation, breach of licence conditions or unauthorised disclosure of patient information.',
      '19.3. Klinik shall remain responsible for claims arising from its own unlawful conduct, negligent platform operations or breach of its applicable data protection obligations.',
      '19.4. Any indemnity shall be subject to applicable law and shall not create liability for losses caused by the indemnified party\'s own wrongdoing.',
    ],
  },
  {
    id: 'fpt-20',
    number: '20',
    title: 'Suspension and Termination',
    content: '20.1. Either party may terminate this Agreement by providing thirty (30) days\' written notice. 20.2. Klinik may temporarily suspend access where:',
    bullets: [
      'A required licence expires or is suspended; Fraud or suspicious transactions are detected; There is a credible patient safety concern; Unauthorised access or data misuse is suspected; The Partner materially breaches these Terms; A regulatory authority requires suspension; or The Partner poses a material security or operational risk.',
      '20.3. Where practicable, Klinik shall communicate the reasons for suspension and provide the Partner an opportunity to respond.',
      '20.4. Immediate suspension may be necessary where patient safety, legal compliance or data security requires urgent action.',
      '20.5. Where a breach can reasonably be remedied, the Partner shall ordinarily be given fifteen (15) days to rectify it.',
      '20.6. Klinik may terminate the relationship immediately for fraud, serious patient safety violations, unlawful operations or other material breaches that cannot reasonably be remedied.',
      '20.7. Upon termination, Partner access shall be disabled and outstanding financial matters reconciled.',
      '20.8. Patient records shall remain subject to applicable legal retention and continuity-of-care requirements.',
      '20.9. Termination shall not extinguish accrued payment obligations or statutory responsibilities.',
    ],
  },
  {
    id: 'fpt-21',
    number: '21',
    title: 'Amendments',
    content: '21.1. Klinik may update these Terms to reflect legal, regulatory, security or operational changes.',
    bullets: [
      '21.2. Material amendments shall be communicated at least fifteen (15) days before taking effect, unless an earlier change is required by law or necessary to address an urgent security or safety issue.',
      '21.3. Partners shall be provided an opportunity to review material changes.',
      '21.4. Where a Partner disagrees with a material amendment, it may terminate the Agreement before the effective date, subject to outstanding obligations.',
      '21.5. Updated versions shall display their effective dates and version numbers.',
    ],
  },
  {
    id: 'fpt-22',
    number: '22',
    title: 'Force Majeure',
    content:
      'Neither party shall be liable for a failure to perform obligations caused by events reasonably beyond its control, provided that it takes reasonable steps to mitigate the consequences and resumes performance when practicable. This clause does not excuse statutory patient-safety, confidentiality, data protection or financial obligations that cannot lawfully be suspended.',
  },
  {
    id: 'fpt-23',
    number: '23',
    title: 'Dispute Resolution',
    content:
      '23.1. The parties shall first attempt to resolve disputes through good-faith discussions. 23.2. If the dispute remains unresolved after thirty (30) days, the parties may agree to mediation in Kenya. 23.3. Where mediation fails or is inappropriate, either party may refer the dispute to the competent courts of Kenya. 23.4. Nothing in this clause prevents either party from seeking urgent injunctive or other appropriate legal relief.',
  },
  {
    id: 'fpt-24',
    number: '24',
    title: 'Governing Law',
    content:
      'This Agreement shall be governed by and interpreted in accordance with the laws of the Republic of Kenya.',
  },
  {
    id: 'fpt-25',
    number: '25',
    title: 'General Provisions',
    content:
      '25.1. This Agreement, together with its applicable schedules, Privacy Policy and Data Processing Agreement, constitutes the contractual framework governing the Partner\'s use of AfyaConnect.',
    bullets: [
      '25.2. If any provision is held invalid, the remaining provisions shall continue to apply.',
      '25.3. Failure to enforce a provision shall not constitute a waiver of that provision.',
      '25.4. The Partner may not transfer its account or contractual obligations without Klinik\'s written approval.',
      '25.5. Electronic acceptance and electronic records shall be recognised to the extent permitted under Kenyan law.',
      '25.6. Where the Partner uses additional services, the applicable service schedule shall form part of this Agreement.',
    ],
  },
  {
    id: 'fpt-sch1',
    number: 'Schedule 1',
    title: 'Facility Category',
    content:
      'The following facility categories may be approved (the obligations applicable to each category shall be determined by its approved services and regulatory requirements):',
    bullets: [
      '1. Retail Pharmacy.',
      '2. Hospital.',
      '3. Medical Clinic.',
      '4. Independent Medical Practitioner.',
      '5. Professional or Multi-Professional Centre.',
      '6. Counselling and Therapy Centre.',
      '7. Diagnostic Laboratory.',
      '8. Nutrition and Wellness Centre.',
      '9. Other approved healthcare service provider.',
    ],
  },
  {
    id: 'fpt-sch2',
    number: 'Schedule 2',
    title: 'Commercial Terms',
    content:
      'Completed from the Partner\'s approved commercial package during onboarding:',
    bullets: [
      'Subscription package, Monthly/annual subscription, Platform commission, Transaction fees, Settlement frequency, Withdrawal charges, Refund procedure, and Effective date as displayed in the Partner\'s account or commercial schedule.',
    ],
  },
  {
    id: 'fpt-sch3',
    number: 'Schedule 3',
    title: 'Partner Acceptance',
    content:
      'By executing Schedule 3 electronically during registration, the undersigned confirms:',
    bullets: [
      '1. I am authorised to represent the applying Facility.',
      '2. The information and documents supplied are accurate and authentic.',
      '3. The Facility holds, or will obtain before activation, the licences and approvals required for its intended activities.',
      '4. I have read and understood the AfyaConnect Facility and Pharmacy Partner Terms of Service.',
      '5. I agree to comply with the obligations applicable to the Facility category.',
      '6. I acknowledge that the Privacy Policy and applicable Data Processing Agreement form part of the contractual framework.',
    ],
  },
];

export const FACILITY_PRIVACY_POLICY_SECTIONS: LegalPolicySection[] = [
  {
    id: 'fpp-1',
    number: '1',
    title: 'Introduction',
    content:
      'Klinik Telehealth Limited, operating AfyaConnect, is committed to protecting the privacy, confidentiality and security of personal information processed through the AfyaConnect platform. Applies To: All Facility and Pharmacy Applicants, Approved Partners and Authorised Users. This Policy is designed to comply with the Constitution of Kenya, the Data Protection Act, 2019, the applicable Data Protection Regulations and relevant healthcare legislation.',
    bullets: [
      'Facility owners and directors.',
      'Business representatives.',
      'Pharmacy owners and superintendents.',
      'Healthcare practitioners.',
      'Facility administrators.',
      'Employees and authorised platform users.',
      'Patients and customers where information is processed through AfyaConnect.',
    ],
  },
  {
    id: 'fpp-2',
    number: '2',
    title: 'Information We Collect',
    content: 'We collect facility, personal, usage, and clinical information strictly necessary for verification, operations, and lawful healthcare delivery:',
    subsections: [
      {
        subtitle: '2.1 Facility and Business Information',
        content: 'We may collect:',
        bullets: [
          'Registered business name, Business registration number, KRA PIN, Business permits, Physical and postal addresses, and Facility contact details.',
          'Ownership and management information, Directors\' and authorised representatives\' details, Professional and facility licences, Regulatory certificates, and Settlement and payment account information.',
        ],
      },
      {
        subtitle: '2.2 Personal Information',
        content: 'Where necessary for verification and account management, we may collect:',
        bullets: [
          'Full names, National identification or passport details, Email addresses, Telephone numbers, Professional registration numbers, Job titles and organisational roles, Electronic signatures, and Authentication and access information.',
        ],
      },
      {
        subtitle: '2.3 Platform Usage Information',
        content: 'We may collect:',
        bullets: [
          'Login and access records, IP and device information, User activity logs, Transaction records, Security events, System usage information, and Support requests and communications.',
        ],
      },
      {
        subtitle: '2.4 Patient and Clinical Information',
        content: 'Depending on the Facility\'s approved services and platform functionality, AfyaConnect may process (as sensitive personal data receiving additional protection):',
        bullets: [
          'Patient identification and contact details, Prescriptions, Medical histories, Diagnoses, Consultation notes, Treatment information, Laboratory results, Vital signs, Appointment records, Pharmacy orders, Referral information, and Payment records relating to healthcare transactions.',
        ],
      },
    ],
  },
  {
    id: 'fpp-3',
    number: '3',
    title: 'Purposes of Processing',
    content:
      'We shall not use sensitive patient information for unrelated commercial advertising. Information may be processed for the following purposes:',
    bullets: [
      '1. Facility application and onboarding; 2. Business and professional verification; 3. Regulatory compliance; 4. Account creation and management.',
      '5. Staff authentication and role allocation; 6. Healthcare service coordination; 7. Prescription and order management; 8. Patient communication.',
      '9. Appointment and consultation administration; 10. Payment processing and reconciliation; 11. Customer support and complaint resolution.',
      '12. Fraud prevention and security monitoring; 13. System performance and reliability; 14. Regulatory reporting and lawful requests.',
      '15. Legal claims, investigations and dispute resolution; 16. Service improvement using appropriately protected and, where possible, de-identified or aggregated information.',
    ],
  },
  {
    id: 'fpp-4',
    number: '4',
    title: 'Lawful Basis for Processing',
    content:
      'Depending on the processing activity, AfyaConnect may rely on performance of a contract, compliance with a legal obligation, consent where required, protection of vital interests, or other lawful grounds recognised under the Data Protection Act. Health information shall only be processed on the specific lawful grounds and under the safeguards applicable to sensitive personal data. A general acceptance of this Privacy Policy shall not be treated as blanket consent to every form of patient health-data processing.',
  },
  {
    id: 'fpp-5',
    number: '5',
    title: 'Health Data Controller and Processor Responsibilities',
    content:
      'The parties recognise that their data protection responsibilities may differ according to the service being provided:',
    subsections: [
      {
        subtitle: '5.1 Facility as Data Controller',
        content:
          'Where a Facility determines why and how patient information is collected and used for clinical care, dispensing, diagnosis, treatment or other healthcare activities, it shall generally act as the data controller for those activities.',
      },
      {
        subtitle: '5.2 Klinik as Data Processor',
        content:
          'Where Klinik processes patient information solely on documented instructions from a Facility to provide hosting, storage, communication, workflow or other platform services, Klinik shall act as a data processor, subject to the applicable Data Processing Agreement.',
      },
      {
        subtitle: '5.3 Klinik as Independent Data Controller',
        content:
          'Klinik may independently determine the purposes and means of processing information required for Facility registration, Partner account administration, Billing and invoicing, Platform security, Fraud prevention, Its own legal compliance, and Partner relationship management.',
      },
      {
        subtitle: '5.4 Shared Responsibilities',
        content:
          'Where the parties jointly determine the purposes and means of processing, their respective obligations shall be documented in an appropriate arrangement. The parties shall not rely solely on the labels used in this Policy where their actual activities indicate a different legal role.',
      },
    ],
  },
  {
    id: 'fpp-6',
    number: '6',
    title: 'Information Sharing',
    content:
      'Access shall be restricted to the information necessary for the relevant purpose. A courier shall not receive unrestricted access to patient clinical records. A pharmacy shall not automatically receive access to unrelated consultations or records held by another Facility. Information may be shared with:',
    bullets: [
      'Authorised healthcare professionals.',
      'Approved pharmacies and facilities involved in a patient\'s service request.',
      'Payment service providers and Approved logistics and delivery providers.',
      'Hosting and technology providers and Customer support service providers.',
      'Regulators and government authorities where legally required, and Professional auditors and legal advisers where appropriate.',
    ],
  },
  {
    id: 'fpp-7',
    number: '7',
    title: 'Data Security',
    content:
      'Klinik shall maintain appropriate technical and organisational safeguards (including Encryption in transit and at rest, Role-based access control, Secure authentication, Access logs and audit trails, Security monitoring, Backup and recovery procedures, Restricted administrative access, Staff confidentiality obligations, and Security assessments and vulnerability management). Facilities shall also implement appropriate internal safeguards. No security system can guarantee absolute protection, but reasonable and legally required measures shall be maintained.',
  },
  {
    id: 'fpp-8',
    number: '8',
    title: 'Data Retention',
    content:
      'Personal information shall be retained only for as long as necessary for the purpose for which it was collected, subject to applicable legal and regulatory retention requirements. Termination of a Facility account shall not automatically result in deletion of patient records where lawful retention or continuity-of-care obligations apply. Where appropriate, information shall be securely deleted, anonymised or returned in accordance with the applicable Data Processing Agreement.',
    bullets: [
      'Retention periods apply across: Business and contractual records; Financial and tax records; Professional and regulatory records; Patient medical records; Security and audit logs; and Disputes and legal claims.',
    ],
  },
  {
    id: 'fpp-9',
    number: '9',
    title: 'Data Subject Rights',
    content: 'Subject to applicable law, individuals may exercise rights including:',
    bullets: [
      'The right to be informed.',
      'The right of access.',
      'The right to correction of inaccurate information.',
      'The right to deletion where legally applicable.',
    ],
  },
];

export const DEFAULT_LEGAL_DOCUMENT_SUMMARIES: LegalDocumentSummary[] = [
  {
    id: 'doc-privacy-policy',
    slug: 'privacy-policy',
    title: 'AfyaConnect Privacy Policy',
    subtitle: 'Protection of Personal & Sensitive Health Information under Kenya DPA 2019',
    current_version: '1.1',
    effective_date: '2026-11-30',
    last_updated_date: '2026-11-30',
    jurisdiction: 'Republic of Kenya',
    updated_at: '2026-11-30T00:00:00.000Z',
  },
  {
    id: 'doc-terms-of-service',
    slug: 'terms-of-service',
    title: 'AfyaConnect Terms of Service',
    subtitle: 'Platform Operating Rules, Clinical Pharmacy Independence & Balanced Liability',
    current_version: '1.1',
    effective_date: '2026-11-30',
    last_updated_date: '2026-11-30',
    jurisdiction: 'Republic of Kenya',
    updated_at: '2026-11-30T00:00:00.000Z',
  },
  {
    id: 'doc-return-refund-policy',
    slug: 'return-refund-policy',
    title: 'Return, Cancellation and Refund Policy',
    subtitle: 'Medicine Quality Quarantine, Cancellations & Dual-Rail Refund Governance',
    current_version: '1.0',
    effective_date: '2026-12-01',
    last_updated_date: '2026-11-12',
    jurisdiction: 'Republic of Kenya',
    updated_at: '2026-11-12T00:00:00.000Z',
  },
  {
    id: 'doc-facility-partner-terms',
    slug: 'facility-partner-terms',
    title: 'Facility & Pharmacy Partner Terms of Service',
    subtitle: 'Contractual Agreement, Licensing Obligations, Commercial Terms & Schedule 3 Acceptance',
    current_version: '1.0',
    effective_date: '2026-11-20',
    last_updated_date: '2026-11-20',
    jurisdiction: 'Republic of Kenya',
    pdf_url: FACILITY_PARTNER_TERMS_PDF_URL,
    updated_at: '2026-11-20T00:00:00.000Z',
  },
  {
    id: 'doc-facility-privacy-policy',
    slug: 'facility-privacy-policy',
    title: 'Facility Privacy Policy and Data Protection Notice',
    subtitle: 'Applicant, Partner & Authorised User Privacy Notice under Kenya DPA 2019',
    current_version: '1.0',
    effective_date: '2026-11-20',
    last_updated_date: '2026-11-20',
    jurisdiction: 'Republic of Kenya',
    pdf_url: FACILITY_PRIVACY_POLICY_PDF_URL,
    updated_at: '2026-11-20T00:00:00.000Z',
  },
  ...DATA_PROTECTION_DOCUMENT_SUMMARIES,
];

export const DEFAULT_LEGAL_DOCUMENT_VERSIONS: LegalDocumentVersion[] = [
  {
    id: 'ver-pp-1.0',
    slug: 'privacy-policy',
    document_title: 'AfyaConnect Privacy Policy',
    version: '1.1',
    status: 'published',
    effective_date: '2026-11-30',
    last_updated_date: '2026-11-30',
    change_summary: 'Reconciled legal entity to Klinik Telehealth Limited, added Data Controller/Processor allocation, unbundled Research vs Marketing consent, and cross-referenced multi-seller invoicing & Patient Privacy Notice.',
    is_material_change: false,
    requires_reconsent: false,
    approved_by_name: 'Legal & Compliance Governance',
    published_at: '2026-11-30T00:00:00.000Z',
    sections: PRIVACY_POLICY_SECTIONS,
    created_at: '2026-11-30T00:00:00.000Z',
  },
  {
    id: 'ver-tos-1.0',
    slug: 'terms-of-service',
    document_title: 'AfyaConnect Terms of Service',
    version: '1.1',
    status: 'published',
    effective_date: '2026-11-30',
    last_updated_date: '2026-11-30',
    change_summary: 'Cross-referenced multi-seller contracting, Patient Privacy Notice, and minor/guardian rules under DPA 2019.',
    is_material_change: false,
    requires_reconsent: false,
    approved_by_name: 'Legal & Compliance Governance',
    published_at: '2026-11-30T00:00:00.000Z',
    sections: TERMS_OF_SERVICE_SECTIONS,
    created_at: '2026-11-30T00:00:00.000Z',
  },
  {
    id: 'ver-rr-1.0',
    slug: 'return-refund-policy',
    document_title: 'Return, Cancellation and Refund Policy',
    version: '1.0',
    status: 'published',
    effective_date: '2026-12-01',
    last_updated_date: '2026-11-12',
    change_summary: 'Approved Return, Cancellation and Refund Policy with dual-payment rules & 48h standard.',
    is_material_change: false,
    requires_reconsent: false,
    approved_by_name: 'Legal & Compliance Governance',
    published_at: '2026-11-12T00:00:00.000Z',
    sections: RETURN_REFUND_POLICY_SECTIONS,
    created_at: '2026-11-12T00:00:00.000Z',
  },
  {
    id: 'ver-fpt-1.0',
    slug: 'facility-partner-terms',
    document_title: 'Facility & Pharmacy Partner Terms of Service',
    version: '1.0',
    status: 'published',
    effective_date: '2026-11-20',
    last_updated_date: '2026-11-20',
    change_summary: 'Published baseline Facility & Pharmacy Partner Terms of Service (v1.0) with Schedules 1, 2 & 3.',
    is_material_change: false,
    requires_reconsent: false,
    approved_by_name: 'Klinik Telehealth Limited Legal & Governance',
    published_at: '2026-11-20T00:00:00.000Z',
    pdf_url: FACILITY_PARTNER_TERMS_PDF_URL,
    sections: FACILITY_PARTNER_TERMS_SECTIONS,
    created_at: '2026-11-20T00:00:00.000Z',
  },
  {
    id: 'ver-fpp-1.0',
    slug: 'facility-privacy-policy',
    document_title: 'Facility Privacy Policy and Data Protection Notice',
    version: '1.0',
    status: 'published',
    effective_date: '2026-11-20',
    last_updated_date: '2026-11-20',
    change_summary: 'Published baseline Facility Privacy Policy & Data Protection Notice (v1.0) under Kenya DPA 2019.',
    is_material_change: false,
    requires_reconsent: false,
    approved_by_name: 'Klinik Telehealth Limited Legal & Governance',
    published_at: '2026-11-20T00:00:00.000Z',
    pdf_url: FACILITY_PRIVACY_POLICY_PDF_URL,
    sections: FACILITY_PRIVACY_POLICY_SECTIONS,
    created_at: '2026-11-20T00:00:00.000Z',
  },
  ...DATA_PROTECTION_DOCUMENT_VERSIONS,
];

export function renderPolicyTextWithSettings(text: string, settings: ComplianceSettings): string {
  return text
    .replace(/\{\{registered_legal_entity\}\}/g, settings.registered_legal_entity)
    .replace(/\{\{registered_office_address\}\}/g, settings.registered_office_address)
    .replace(/\{\{dpo_name_or_title\}\}/g, settings.dpo_name_or_title)
    .replace(/\{\{dpo_email\}\}/g, settings.dpo_email)
    .replace(/\{\{dpo_phone\}\}/g, settings.dpo_phone)
    .replace(/\{\{support_email\}\}/g, settings.support_email)
    .replace(/\{\{support_phone\}\}/g, settings.support_phone)
    .replace(/\{\{website_url\}\}/g, settings.website_url);
}

export function getDefaultPolicyBySlug(slug: LegalDocumentSlug): {
  summary: LegalDocumentSummary;
  version: LegalDocumentVersion;
} {
  const summary =
    DEFAULT_LEGAL_DOCUMENT_SUMMARIES.find((s) => s.slug === slug) || DEFAULT_LEGAL_DOCUMENT_SUMMARIES[0];
  const version =
    DEFAULT_LEGAL_DOCUMENT_VERSIONS.find((v) => v.slug === slug) || DEFAULT_LEGAL_DOCUMENT_VERSIONS[0];
  return { summary, version };
}
