import {
  ComplianceSettings,
  LegalDocumentSlug,
  LegalDocumentSummary,
  LegalDocumentVersion,
  LegalPolicySection,
} from '../types';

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
    title: 'Introduction',
    content:
      'Welcome to AfyaConnect, a healthcare technology and digital pharmacy platform operated by Klinik Telehealth ("Klinik", "we", "our", or "us"). AfyaConnect connects patients and customers with licensed pharmacies, qualified healthcare professionals, and delivery partners across Kenya. We are committed to protecting your privacy and safeguarding your personal and health information in accordance with the Constitution of Kenya (Article 31), the Data Protection Act, 2019, the Data Protection (General) Regulations, 2021, the Health Act, 2017, the Pharmacy and Poisons Act (Cap. 244), and other applicable Kenyan laws.',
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
    title: 'Customer Consent (Unbundled, Specific & Withdrawable)',
    content:
      'Your consent on AfyaConnect is never bundled or coerced. Acceptance of the Terms of Service and Privacy Policy is separate from optional marketing communications. You may withdraw optional consent at any time via your Customer Profile → My Data & Privacy section or by contacting our DPO/Support team.',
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
    title: 'Platform Operating Model & Allocation of Responsibilities',
    content:
      'AfyaConnect coordinates four distinct ecosystem roles: (a) Klinik provides and maintains the digital technology marketplace, verification workflows, audit logging, and designated payment rails; (b) Participating Licensed Pharmacies verify prescriptions, determine clinical suitability, price and supply products, maintain batch quality, and handle pharmacy-level complaints; (c) Independent Healthcare Professionals provide medical consultations and issue clinical guidance; and (d) Contracted Delivery / Fleet Partners transport sealed consignments from pharmacies to customers. IMPORTANT BALANCED RESPONSIBILITY CLAUSE: These operational allocations do not exclude, waive, or limit any independent statutory or legal responsibility that Klinik, a participating pharmacy, a healthcare professional, or a delivery partner may have under Kenyan law.',
  },
  {
    id: 'tos-3',
    number: '3',
    title: 'Eligibility & Customer Accounts',
    content:
      'You must be at least 18 years old and legally capable of entering contracts under Kenyan law to create a Customer account. You are responsible for maintaining the confidentiality of your credentials and OTP codes and for keeping delivery contact details accurate. Facility staff and courier credentials are strictly separated from Customer accounts.',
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

export const DEFAULT_LEGAL_DOCUMENT_SUMMARIES: LegalDocumentSummary[] = [
  {
    id: 'doc-privacy-policy',
    slug: 'privacy-policy',
    title: 'AfyaConnect Privacy Policy',
    subtitle: 'Protection of Personal & Sensitive Health Information under Kenya DPA 2019',
    current_version: '1.0',
    effective_date: '2023-07-10',
    last_updated_date: '2026-11-12',
    jurisdiction: 'Republic of Kenya',
    updated_at: '2026-11-12T00:00:00.000Z',
  },
  {
    id: 'doc-terms-of-service',
    slug: 'terms-of-service',
    title: 'AfyaConnect Terms of Service',
    subtitle: 'Platform Operating Rules, Clinical Pharmacy Independence & Balanced Liability',
    current_version: '1.0',
    effective_date: '2026-11-12',
    last_updated_date: '2026-11-12',
    jurisdiction: 'Republic of Kenya',
    updated_at: '2026-11-12T00:00:00.000Z',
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
];

export const DEFAULT_LEGAL_DOCUMENT_VERSIONS: LegalDocumentVersion[] = [
  {
    id: 'ver-pp-1.0',
    slug: 'privacy-policy',
    document_title: 'AfyaConnect Privacy Policy',
    version: '1.0',
    status: 'published',
    effective_date: '2023-07-10',
    last_updated_date: '2026-11-12',
    change_summary: 'Approved baseline Kenya Data Protection Act 2019 Privacy Policy.',
    is_material_change: false,
    requires_reconsent: false,
    approved_by_name: 'Legal & Compliance Governance',
    published_at: '2026-11-12T00:00:00.000Z',
    sections: PRIVACY_POLICY_SECTIONS,
    created_at: '2026-11-12T00:00:00.000Z',
  },
  {
    id: 'ver-tos-1.0',
    slug: 'terms-of-service',
    document_title: 'AfyaConnect Terms of Service',
    version: '1.0',
    status: 'published',
    effective_date: '2026-11-12',
    last_updated_date: '2026-11-12',
    change_summary: 'Approved baseline Terms of Service including balanced operating allocation.',
    is_material_change: false,
    requires_reconsent: false,
    approved_by_name: 'Legal & Compliance Governance',
    published_at: '2026-11-12T00:00:00.000Z',
    sections: TERMS_OF_SERVICE_SECTIONS,
    created_at: '2026-11-12T00:00:00.000Z',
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
