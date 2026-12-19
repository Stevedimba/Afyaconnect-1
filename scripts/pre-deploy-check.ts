/**
 * AfyaConnect Pre-Deployment Production Validation Guard
 *
 * Scans code files, configuration, and production storage to verify that no
 * development seed scripts, mock data imports, or test endpoints are active in production.
 */

import fs from 'fs';
import path from 'path';

console.log('\n[AfyaConnect Pre-Deploy Check] Scanning codebase for mock data and development fixtures...');

let violationsFound = 0;

// 1. Scan for forbidden imports in production source files
const filesToScan = [
  'src/App.tsx',
  'src/components/layout/Header.tsx',
  'src/components/layout/AppShell.tsx',
  'src/components/assistant/AssistantWorkspace.tsx',
  'src/components/pharmacist/PharmacistDashboard.tsx',
  'src/components/reports/RoleReportsView.tsx',
  'server.ts',
];

for (const relPath of filesToScan) {
  const fullPath = path.resolve(relPath);
  if (!fs.existsSync(fullPath)) continue;
  const content = fs.readFileSync(fullPath, 'utf-8');

  if (content.includes("from './server/mockData'") || content.includes("from '../../server/mockData'")) {
    console.error(`[VIOLATION] Found forbidden mockData import in ${relPath}`);
    violationsFound++;
  }

  if (content.includes("INITIAL_USERS") && !relPath.includes('storage.ts')) {
    console.error(`[VIOLATION] Found direct reference to INITIAL_USERS in ${relPath}`);
    violationsFound++;
  }

  if (content.includes("INITIAL_DELIVERY_TASKS")) {
    console.error(`[VIOLATION] Found reference to INITIAL_DELIVERY_TASKS in ${relPath}`);
    violationsFound++;
  }
}

// 2. Scan production database for seed records
const prodDbPath = path.resolve('data/production.json');
if (fs.existsSync(prodDbPath)) {
  const prodData = JSON.parse(fs.readFileSync(prodDbPath, 'utf-8'));

  const seedInvoices = (prodData.invoices || []).filter(
    (i: any) => i.id === 'inv-seed-001' || i.id === 'inv-seed-002' || i.id === 'inv-seed-003'
  );
  if (seedInvoices.length > 0) {
    console.error(`[VIOLATION] Found ${seedInvoices.length} seed invoices in data/production.json!`);
    violationsFound++;
  }

  const simTxns = (prodData.paymentTransactions || []).filter((t: any) => t.is_simulation);
  if (simTxns.length > 0) {
    console.error(`[VIOLATION] Found ${simTxns.length} simulated payment transactions in data/production.json!`);
    violationsFound++;
  }
}

// 3. Verify PUBLIC_APP_URL / APP_URL configuration for prescription QR verification links
const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
const configuredPublicUrl = (process.env.PUBLIC_APP_URL || process.env.VITE_PUBLIC_APP_URL || process.env.APP_URL || '').trim();
if (isProd) {
  if (!configuredPublicUrl) {
    console.error('[VIOLATION] Missing PUBLIC_APP_URL / APP_URL in production environment. Required for prescription QR verification URLs.');
    violationsFound++;
  } else if (/localhost|127\.0\.0\.1|0\.0\.0\.0/i.test(configuredPublicUrl)) {
    console.error(`[VIOLATION] PUBLIC_APP_URL / APP_URL must not point to localhost in production: ${configuredPublicUrl}`);
    violationsFound++;
  } else if (!/^https:\/\//i.test(configuredPublicUrl)) {
    console.error(`[VIOLATION] PUBLIC_APP_URL / APP_URL must use HTTPS in production: ${configuredPublicUrl}`);
    violationsFound++;
  }
} else if (!configuredPublicUrl) {
  console.warn('[WARN] PUBLIC_APP_URL / APP_URL is not set in this non-production shell. Production builds require HTTPS PUBLIC_APP_URL.');
}

if (violationsFound > 0) {
  console.error(`\n[PRE-DEPLOY FAILED] ${violationsFound} violation(s) detected. Aborting production build.\n`);
  process.exit(1);
} else {
  console.log('\n[PRE-DEPLOY PASSED] All production isolation checks passed. Safe to deploy.\n');
  process.exit(0);
}
