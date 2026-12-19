/**
 * AfyaConnect Backfill Script: consultation_prescriptions -> Supabase
 *
 * Reads consultationPrescriptions from /app/data/production.json (or AFYACONNECT_DATA_DIR/production.json
 * or --file=<path>) and upserts them into public.consultation_prescriptions via service_role.
 *
 * Defaults to DRY-RUN mode. Pass --apply to write rows to Supabase.
 * NEVER logs patient names, phone numbers, addresses, DOBs, or allergies.
 *
 * Usage:
 *   npx tsx scripts/backfill-consultation-prescriptions.ts
 *   npx tsx scripts/backfill-consultation-prescriptions.ts --apply
 *   npx tsx scripts/backfill-consultation-prescriptions.ts --file=./data/production.json --apply
 */

import fs from 'fs';
import path from 'path';
import { supabaseRepository } from '../src/server/supabaseRepository.ts';

function parseArgs(argv: string[]): { apply: boolean; filePath: string } {
  let apply = false;
  let filePath = process.env.AFYACONNECT_DATA_DIR
    ? path.resolve(process.env.AFYACONNECT_DATA_DIR, 'production.json')
    : '/app/data/production.json';

  for (const arg of argv) {
    if (arg === '--apply') {
      apply = true;
    } else if (arg.startsWith('--file=')) {
      filePath = path.resolve(arg.slice('--file='.length));
    }
  }
  return { apply, filePath };
}

async function main() {
  const { apply, filePath } = parseArgs(process.argv.slice(2));
  console.log(`[Backfill] Mode: ${apply ? 'APPLY (WRITING TO SUPABASE)' : 'DRY-RUN (no writes)'}`);
  console.log(`[Backfill] Source file: ${filePath}`);

  if (!fs.existsSync(filePath)) {
    console.error(`[Backfill] Source file not found: ${filePath}`);
    process.exit(1);
  }

  let parsed: any;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch (err: any) {
    console.error(`[Backfill] Failed to parse JSON source file: ${err?.message || String(err)}`);
    process.exit(1);
  }

  const state = parsed?.state && Array.isArray(parsed.state.pharmacies) ? parsed.state : parsed;
  const records: any[] = Array.isArray(state?.consultationPrescriptions)
    ? state.consultationPrescriptions
    : [];

  console.log(`[Backfill] Found ${records.length} consultationPrescriptions record(s).`);

  let inserted = 0;
  let skipped = 0;
  let failed = 0;

  if (apply && !supabaseRepository.hasServiceRole()) {
    console.error('[Backfill] SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required when running with --apply.');
    process.exit(1);
  }

  for (const rx of records) {
    const id = String(rx?.id || '').trim();
    const ref = String(rx?.prescription_reference || '').trim();
    const verCode = String(rx?.verification_code || '').trim();

    if (!id || !ref || !verCode) {
      skipped += 1;
      console.warn(`[Backfill] SKIPPED invalid record (missing id/reference/verification_code). id=${id || 'missing'} ref=${ref || 'missing'}`);
      continue;
    }

    if (!apply) {
      inserted += 1;
      console.log(`[Backfill] [DRY-RUN] Would upsert ref=${ref} id=${id} status=${String(rx.status || 'issued')}`);
      continue;
    }

    const res = await supabaseRepository.insertConsultationPrescriptionToSupabase(rx);
    if (res.ok) {
      inserted += 1;
      console.log(`[Backfill] UPSERTED ref=${ref} id=${id}`);
    } else {
      failed += 1;
      console.error(`[Backfill] FAILED ref=${ref} id=${id} code=${res.code || 'UNKNOWN'}`);
    }
  }

  console.log(
    `[Backfill] Summary (${apply ? 'APPLY' : 'DRY-RUN'}): total=${records.length} inserted=${inserted} skipped=${skipped} failed=${failed}`
  );
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(`[Backfill] Unhandled error: ${err?.message || String(err)}`);
  process.exit(1);
});
