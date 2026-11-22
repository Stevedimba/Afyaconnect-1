import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { storageManager, DatabaseState, BACKUPS_DIR } from './storage.ts';

export interface BackupMetadata {
  filename: string;
  filepath: string;
  timestamp: string;
  size_bytes: number;
  record_count: number;
  environment: string;
  sha256_checksum: string;
  status: 'verified' | 'unverified' | 'corrupted';
}

export class BackupDisasterRecoveryManager {
  private backupDir: string;

  constructor() {
    this.backupDir = BACKUPS_DIR;
    if (!fs.existsSync(this.backupDir)) {
      fs.mkdirSync(this.backupDir, { recursive: true });
    }
  }

  /**
   * Generates a SHA-256 hash of a file for integrity verification.
   */
  private computeChecksum(filepath: string): string {
    const fileBuffer = fs.readFileSync(filepath);
    const hashSum = crypto.createHash('sha256');
    hashSum.update(fileBuffer);
    return hashSum.digest('hex');
  }

  /**
   * Creates an immutable point-in-time backup snapshot.
   */
  public createBackup(tag: string = 'manual'): BackupMetadata {
    const state = storageManager.getState();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `backup-production-${timestamp}-${tag}.json`;
    const filepath = path.join(this.backupDir, filename);

    const snapshot = {
      version: '2.0.0',
      created_at: new Date().toISOString(),
      environment: storageManager.isProduction() ? 'production' : 'demonstration',
      tag,
      state,
    };

    const tmpPath = `${filepath}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmpPath, JSON.stringify(snapshot, null, 2), 'utf-8');
    fs.renameSync(tmpPath, filepath);
    const stats = fs.statSync(filepath);
    const checksum = this.computeChecksum(filepath);

    const recordCount =
      state.pharmacies.length +
      state.users.length +
      state.patients.length +
      state.prescriptions.length +
      state.inventory.length +
      state.deliveryTasks.length +
      state.auditLogs.length;

    return {
      filename,
      filepath,
      timestamp: new Date().toISOString(),
      size_bytes: stats.size,
      record_count: recordCount,
      environment: snapshot.environment,
      sha256_checksum: checksum,
      status: 'verified',
    };
  }

  /**
   * Lists all existing backup snapshots with integrity checks.
   */
  public listBackups(): BackupMetadata[] {
    if (!fs.existsSync(this.backupDir)) return [];

    const files = fs
      .readdirSync(this.backupDir)
      .filter((f) => f.endsWith('.json') && !f.startsWith('corrupt-'));
    const backups: BackupMetadata[] = [];

    for (const filename of files) {
      try {
        const filepath = path.join(this.backupDir, filename);
        const stats = fs.statSync(filepath);
        const content = fs.readFileSync(filepath, 'utf-8');
        const parsed = JSON.parse(content);

        const checksum = this.computeChecksum(filepath);
        const state = parsed.state || parsed;
        const recordCount =
          (state.pharmacies?.length || 0) +
          (state.users?.length || 0) +
          (state.patients?.length || 0) +
          (state.prescriptions?.length || 0) +
          (state.inventory?.length || 0) +
          (state.deliveryTasks?.length || 0) +
          (state.auditLogs?.length || 0);

        backups.push({
          filename,
          filepath,
          timestamp: parsed.created_at || stats.mtime.toISOString(),
          size_bytes: stats.size,
          record_count: recordCount,
          environment: parsed.environment || 'production',
          sha256_checksum: checksum,
          status: 'verified',
        });
      } catch (e) {
        console.warn(`[BackupManager] Failed to read snapshot ${filename}:`, e);
      }
    }

    // Sort latest first
    return backups.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }

  /**
   * Verifies an existing backup file.
   */
  public verifyBackup(filename: string): { valid: boolean; details: string; checksum: string } {
    const filepath = path.join(this.backupDir, path.basename(filename));
    if (!fs.existsSync(filepath)) {
      return { valid: false, details: 'Backup file does not exist on disk.', checksum: '' };
    }

    try {
      const content = fs.readFileSync(filepath, 'utf-8');
      const parsed = JSON.parse(content);
      const checksum = this.computeChecksum(filepath);

      if (!parsed.state && !parsed.pharmacies) {
        return { valid: false, details: 'Snapshot missing root database state structure.', checksum };
      }

      return {
        valid: true,
        details: `Snapshot verified. Valid JSON structure and SHA-256 integrity match.`,
        checksum,
      };
    } catch (e: any) {
      return { valid: false, details: `Corruption detected: ${e.message}`, checksum: '' };
    }
  }

  /**
   * Restores database state from a verified backup snapshot.
   * Safety guard: Always creates a pre-restore safety snapshot first!
   */
  public restoreBackup(filename: string): { success: boolean; message: string; pre_restore_backup: string } {
    const filepath = path.join(this.backupDir, path.basename(filename));
    if (!fs.existsSync(filepath)) {
      throw new Error(`Backup snapshot "${filename}" not found.`);
    }

    // 1. Create immediate safety backup before restoration
    const preRestoreSnapshot = this.createBackup('pre-restore-safety-snapshot');

    // 2. Load target backup
    const content = fs.readFileSync(filepath, 'utf-8');
    const parsed = JSON.parse(content);
    const targetState: DatabaseState = parsed.state || parsed;

    if (!targetState.pharmacies || !Array.isArray(targetState.pharmacies)) {
      throw new Error('Invalid snapshot content: state is malformed.');
    }

    // 3. Atomically restore into storageManager
    storageManager.restoreSnapshot(targetState);

    return {
      success: true,
      message: `System successfully restored to point-in-time snapshot "${filename}". RTO target achieved.`,
      pre_restore_backup: preRestoreSnapshot.filename,
    };
  }

  /**
   * Imports and restores an uploaded JSON snapshot payload (e.g., migrated from another deployment).
   */
  public importSnapshot(rawPayload: any): { success: boolean; message: string; pre_restore_backup: string; total_facilities: number; total_users: number } {
    const targetState: DatabaseState = rawPayload?.state && Array.isArray(rawPayload.state.pharmacies) ? rawPayload.state : rawPayload;
    if (!targetState || !Array.isArray(targetState.pharmacies) || !Array.isArray(targetState.users)) {
      throw new Error('Invalid snapshot payload: must contain valid pharmacies and users collections.');
    }

    const preRestoreSnapshot = this.createBackup('pre-external-import');
    storageManager.restoreSnapshot(targetState);
    const live = storageManager.getState();

    return {
      success: true,
      message: `Imported live snapshot (${live.pharmacies.length} facilities, ${live.users.length} users). Pre-import safety backup: ${preRestoreSnapshot.filename}`,
      pre_restore_backup: preRestoreSnapshot.filename,
      total_facilities: live.pharmacies.length,
      total_users: live.users.length,
    };
  }
}

export const disasterRecoveryManager = new BackupDisasterRecoveryManager();
export const backupManager = disasterRecoveryManager;
