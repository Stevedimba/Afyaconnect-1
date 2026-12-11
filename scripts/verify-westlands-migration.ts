import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  storageManager,
  migrateStaleFacilityState,
  STALE_WESTLANDS_FACILITY_ID,
  LIVE_WESTLANDS_FACILITY_ID,
} from '../src/server/storage.ts';
import { supabaseRepository } from '../src/server/supabaseRepository.ts';

// Load local env vars if needed (never overrides existing env)
for (const envFile of ['.env.local', '.env']) {
  const fullEnvPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullEnvPath)) {
    for (const line of fs.readFileSync(fullEnvPath, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  }
}

async function run() {
  console.log('1) Testing local migrateStaleFacilityState inventory merge + orphan migration...');
  const clonedState = JSON.parse(JSON.stringify(storageManager.getState()));
  const now = new Date().toISOString();

  clonedState.inventory = [
    {
      id: 'inv-live-amoxil',
      pharmacy_id: LIVE_WESTLANDS_FACILITY_ID,
      item_type: 'medication',
      brand_name: 'Amoxil 500mg Tablet',
      generic_name: 'Amoxicillin',
      dosage_form: 'Tablet',
      strength: '500mg',
      category: 'Anti-Infective',
      current_stock: 25,
      reorder_level: 15,
      unit_price_kes: 250,
      batch_number: 'BATCH-2026-888',
      expiry_date: '2028-12-09',
      storage_condition: 'Store below 25°C',
      status: 'in_stock',
      created_at: '2026-12-08T10:00:00.000Z',
    },
    {
      id: 'inv-stale-amoxil',
      pharmacy_id: STALE_WESTLANDS_FACILITY_ID,
      item_type: 'medication',
      brand_name: 'Amoxil 500mg Tablet',
      generic_name: 'Amoxicillin',
      dosage_form: 'Tablet',
      strength: '500mg',
      category: 'Anti-Infective',
      current_stock: 50,
      reorder_level: 15,
      unit_price_kes: 250,
      batch_number: 'BATCH-2026-888',
      expiry_date: '2028-12-09',
      storage_condition: 'Store below 25°C',
      status: 'in_stock',
      created_at: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'inv-stale-paracetamol',
      pharmacy_id: STALE_WESTLANDS_FACILITY_ID,
      item_type: 'medication',
      brand_name: 'Paracetamol 500mg',
      generic_name: 'Paracetamol',
      dosage_form: 'Tablet',
      strength: '500mg',
      category: 'Analgesic',
      current_stock: 100,
      reorder_level: 20,
      unit_price_kes: 30,
      batch_number: 'BATCH-2026-101',
      expiry_date: '2028-06-30',
      storage_condition: 'Store below 25°C',
      status: 'in_stock',
      created_at: '2026-12-01T10:05:00.000Z',
    },
  ];

  clonedState.prescriptions = [
    {
      id: 'rx-stale-1',
      pharmacy_id: STALE_WESTLANDS_FACILITY_ID,
      patient_id: 'pat-1',
      patient_name: 'Jane Doe',
      prescription_code: 'RX-STALE-01',
      prescriber_name: 'Dr. Test',
      prescriber_reg_no: 'A123',
      status: 'pending_verification',
      items: [],
      created_at: now,
    },
  ];

  clonedState.customerOrders = [
    {
      id: 'ORD-STALE-1',
      order_number: 'ORD-STALE-1',
      customer_id: 'cust-1',
      customer_name: 'Jane Doe',
      customer_phone: '+254700000001',
      pharmacy_id: STALE_WESTLANDS_FACILITY_ID,
      pharmacy_name: 'Westlands Pharmacy',
      order_type: 'otc',
      items: [],
      product_fees_kes: 250,
      delivery_fee_kes: 150,
      service_fee_kes: 30,
      total_kes: 430,
      delivery_type: 'delivery',
      status: 'awaiting_payment',
      payment_method: 'mpesa',
      payment_status: 'unpaid',
      created_at: now,
      updated_at: now,
    },
  ];

  clonedState.prescriptionTickets = [
    {
      id: 'TKT-STALE-1',
      pharmacy_id: STALE_WESTLANDS_FACILITY_ID,
      customer_id: 'cust-1',
      customer_name: 'Jane Doe',
      customer_phone: '+254700000001',
      status: 'awaiting_review',
      created_at: now,
      updated_at: now,
    },
  ];

  clonedState.financeWallets = [
    {
      id: 'wal-live',
      wallet_code: 'WAL-LIVE',
      owner_type: 'facility',
      owner_id: LIVE_WESTLANDS_FACILITY_ID,
      owner_name: 'Westlands Pharmacy',
      facility_type: 'pharmacy',
      currency: 'KES',
      pending_settlement_kes: 0,
      available_balance_kes: 500,
      disputed_amount_kes: 0,
      reserved_withdrawal_kes: 0,
      total_balance_kes: 500,
      withdrawable_balance_kes: 500,
      is_pnd_active: false,
      status: 'active',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'wal-stale',
      wallet_code: 'WAL-STALE',
      owner_type: 'facility',
      owner_id: STALE_WESTLANDS_FACILITY_ID,
      owner_name: 'Westlands Pharmacy',
      facility_type: 'pharmacy',
      currency: 'KES',
      pending_settlement_kes: 200,
      available_balance_kes: 1000,
      disputed_amount_kes: 0,
      reserved_withdrawal_kes: 0,
      total_balance_kes: 1200,
      withdrawable_balance_kes: 1200,
      is_pnd_active: false,
      status: 'active',
      created_at: now,
      updated_at: now,
    },
  ];

  clonedState.walletLedgerEntries = [
    {
      id: 'led-stale-1',
      entry_ref: 'LED-1',
      transaction_group_id: 'GRP-1',
      wallet_id: 'wal-stale',
      owner_type: 'facility',
      owner_id: STALE_WESTLANDS_FACILITY_ID,
      bucket: 'available_balance',
      entry_type: 'credit',
      amount_kes: 1000,
      balance_after_kes: 1000,
      category: 'settlement_release',
      source_type: 'customer_order',
      source_id: 'ORD-STALE-1',
      narration: 'Early sale',
      created_by_id: 'system',
      created_by_role: 'system',
      created_at: now,
    },
  ];

  const migResult = migrateStaleFacilityState(
    clonedState,
    STALE_WESTLANDS_FACILITY_ID,
    LIVE_WESTLANDS_FACILITY_ID
  );

  assert.equal(migResult.changed, true);
  assert.equal(migResult.mergedInventoryCount, 1);
  assert.equal(migResult.removedInventoryCount, 1);
  assert.equal(
    clonedState.inventory.filter((i: any) => i.pharmacy_id === STALE_WESTLANDS_FACILITY_ID).length,
    0,
    'Zero stale inventory rows may remain'
  );
  const liveInv = clonedState.inventory.filter((i: any) => i.pharmacy_id === LIVE_WESTLANDS_FACILITY_ID);
  assert.equal(liveInv.length, 2, 'Live inventory must have 2 merged/migrated rows with zero duplicates');
  const amoxil = liveInv.find((i: any) => i.batch_number === 'BATCH-2026-888');
  const para = liveInv.find((i: any) => i.batch_number === 'BATCH-2026-101');
  assert.equal(amoxil?.current_stock, 75, 'Amoxil stock must sum 25 + 50 = 75');
  assert.equal(para?.current_stock, 100, 'Paracetamol must migrate with qty 100');

  assert.equal(clonedState.prescriptions[0].pharmacy_id, LIVE_WESTLANDS_FACILITY_ID);
  assert.equal(clonedState.customerOrders[0].pharmacy_id, LIVE_WESTLANDS_FACILITY_ID);
  assert.equal(clonedState.prescriptionTickets[0].pharmacy_id, LIVE_WESTLANDS_FACILITY_ID);
  assert.equal(clonedState.financeWallets.length, 1);
  assert.equal(clonedState.financeWallets[0].owner_id, LIVE_WESTLANDS_FACILITY_ID);
  assert.equal(clonedState.financeWallets[0].total_balance_kes, 1700);
  assert.equal(clonedState.walletLedgerEntries[0].wallet_id, 'wal-live');
  assert.equal(clonedState.walletLedgerEntries[0].owner_id, LIVE_WESTLANDS_FACILITY_ID);
  console.log('   PASS: Local inventory merge & all orphan records migrated cleanly.');

  console.log('2) Testing Supabase public.facilities write guard...');
  if (supabaseRepository.isConfigured()) {
    const liveCheck = await supabaseRepository.verifyFacilityExists(LIVE_WESTLANDS_FACILITY_ID);
    assert.equal(liveCheck.exists, true, 'Live Westlands ID must exist in public.facilities');
    assert.equal(liveCheck.facility?.pharmacy_code, 'AFYA-356');

    const staleCheck = await supabaseRepository.verifyFacilityExists(STALE_WESTLANDS_FACILITY_ID);
    assert.equal(staleCheck.exists, false, 'Stale Westlands ID must NOT exist in public.facilities');

    const codeCheck = await supabaseRepository.verifyFacilityExists('AFYA-356');
    assert.equal(codeCheck.exists, false, 'Non-UUID premise code must be rejected as facility_id');
    console.log('   PASS: Supabase public.facilities guard accepts live UUID and rejects stale/non-UUID IDs.');
  } else {
    console.log('   SKIPPED Supabase live check (not configured in CLI env).');
  }
}

run()
  .then(() => {
    console.log('ALL WESTLANDS MIGRATION & GUARD CHECKS PASSED.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('VERIFICATION FAILED:', err);
    process.exit(1);
  });
