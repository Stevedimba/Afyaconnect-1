# AFYACONNECT: DISASTER RECOVERY & BUSINESS CONTINUITY PLAN (BCP)

**Document Classification:** Confidential / Healthcare Operations  
**System Name:** AfyaConnect Telehealth & Pharmacy SaaS Network  
**Target RTO:** < 15 minutes (Recovery Time Objective)  
**Target RPO:** < 1 hour (Recovery Point Objective)  
**Governance:** Kenya Data Protection Act 2019 (ODPC) & Pharmacy and Poisons Board (PPB) Good Dispensing Practice

---

## 1. Objectives & Scope

The AfyaConnect Disaster Recovery Framework is engineered to protect patient clinical records, electronic prescription tickets, inventory balances, courier delivery proofs, and multi-tenant billing data against infrastructure failures, data corruption, ransomware, or unexpected service disruption.

### Core Metrics:
| Metric | Target SLA | Implementation Mechanism |
|---|---|---|
| **RPO (Recovery Point Objective)** | < 1 hour | Automated hourly point-in-time state snapshots stored in `data/backups/`. |
| **RTO (Recovery Time Objective)** | < 15 minutes | Single-click atomic restore with automated pre-restore safety snapshot. |
| **Integrity Assurance** | 100% SHA-256 Validated | Cryptographic hash calculated upon creation and re-verified on restore. |
| **Tenant Isolation** | Strict Multi-Facility Segregation | Tenant facility partitions preserved across all snapshot transitions. |

---

## 2. Backup Architecture & Snapshot Strategy

### 2.1 Snapshot Directory & Naming Convention
All backups are stored in the secure local data directory: `data/backups/`
```
data/backups/backup-{environment}-{timestamp}-{tag}.json
```
Example: `backup-production-2026-11-09T04-24-03-113Z-cybersecurity-hardening-verification.json`

### 2.2 Snapshot Payload Structure
Each snapshot comprises an envelope containing metadata and the complete multi-tenant database state:
```json
{
  "version": "2.0.0",
  "created_at": "2026-11-09T04:24:03.113Z",
  "environment": "production",
  "tag": "manual-or-automated-tag",
  "state": {
    "pharmacies": [...],
    "users": [...],
    "patients": [...],
    "prescriptions": [...],
    "inventory": [...],
    "deliveryTasks": [...],
    "courierProfiles": [...],
    "prescriptionTickets": [...],
    "auditLogs": [...]
  }
}
```

### 2.3 Cryptographic Integrity (SHA-256)
Every snapshot written to disk is immediately hashed using SHA-256. The hash is logged in the system manifest. Any modification or bit rot renders the snapshot `corrupted`, preventing accidental restore of compromised files.

---

## 3. Disaster Recovery Restoration Procedure

### Step-by-Step Restoration Protocol:
1. **Initiate Restore Request:**
   - SuperAdmin navigates to **Governance ➔ Platform & Cyber Hardening ➔ Disaster Recovery & RTO**.
   - Selects target verified snapshot from the point-in-time history table.
2. **Automated Safety Snapshot:**
   - The system automatically captures a `pre-restore-safety-snapshot` of current runtime memory and disk state before executing any changes.
3. **Atomic State Swap:**
   - Database state is loaded, schema-validated, and atomically substituted in `storageManager.restoreSnapshot()`.
4. **Broadcast & Audit Event:**
   - Audit trail registers a high-priority entry: `SYSTEM_DISASTER_RECOVERY_RESTORE_EXECUTED`.
   - Connected clients receive instant notification to refresh active state.

---

## 4. Disaster Recovery Scenarios & Playbooks

### Scenario A: Unintended Bulk Deletion of Prescription Tickets
- **Trigger:** Accidental bulk operation removes active prescription tickets.
- **Action:**
  1. Access `PlatformHardeningConsole` ➔ **Disaster Recovery** tab.
  2. Locate the most recent snapshot prior to the incident timestamp.
  3. Click **Restore Snapshot**.
  4. Verify ticket count in **Prescription Tickets** workflow.
  5. Recovery duration: ~35 seconds.

### Scenario B: Storage Host Infrastructure Failure
- **Trigger:** Cloud VM or disk volume failure.
- **Action:**
  1. Spin up replacement compute instance.
  2. Restore repository and backup archive from off-site storage.
  3. Execute `npm run test:cybersecurity` to verify 10/10 security controls pass.
  4. Start application with `npm run start`.
  5. Recovery duration: ~8 minutes (well within 15-minute RTO SLA).

---

## 5. Automated Verification Status

The disaster recovery engine is verified on every continuous integration run via:
```bash
npm run test:cybersecurity
```
**Verification Evidence:**
- Point-in-time snapshot creation: **PASS**
- Cryptographic SHA-256 integrity match: **PASS**
- Pre-restore snapshot safety guard: **PASS**
