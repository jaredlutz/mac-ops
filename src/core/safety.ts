import { randomUUID } from 'crypto';
import type { SystemState } from './state-machine.js';
import type { EnhancedSnapshot } from '../metrics.js';
import { getSnapshotStore } from '../storage/snapshot-store.js';
import { join } from 'path';
import { homedir } from 'os';

const SNAPSHOT_DIR = process.env.SNAPSHOT_DIR || join(homedir(), '.mac-ops', 'snapshots');

export interface Snapshot {
  id: string;
  timestamp: Date;
  state: SystemState;
  metrics: EnhancedSnapshot;
  actions: ActionLog[];
  filePath: string; // Local filesystem path
}

export interface ActionLog {
  id: string;
  timestamp: Date;
  action: string;
  parameters: Record<string, any>;
  result: 'success' | 'failure' | 'pending';
  error?: string;
}

let actionLogs: ActionLog[] = [];

export async function createSnapshot(
  state: SystemState,
  metrics: EnhancedSnapshot
): Promise<Snapshot> {
  const snapshotStore = getSnapshotStore();
  const snapshotId = snapshotStore.generateSnapshotId();
  
  const snapshot: Snapshot = {
    id: snapshotId,
    timestamp: new Date(),
    state,
    metrics,
    actions: [...actionLogs], // Copy current action logs
    filePath: '' // Will be set by snapshot store
  };

  await snapshotStore.saveSnapshot(snapshot);
  
  // Update filePath after saving
  const snapshotDir = (snapshotStore as any).snapshotDir || SNAPSHOT_DIR;
  snapshot.filePath = `${snapshotDir}/${snapshotId}.json`;

  return snapshot;
}

export async function rollbackToSnapshot(snapshotId: string): Promise<void> {
  const snapshotStore = getSnapshotStore();
  const snapshot = await snapshotStore.loadSnapshot(snapshotId);

  if (!snapshot) {
    throw new Error(`Snapshot ${snapshotId} not found`);
  }

  // Rollback logic would go here
  // For now, this is a placeholder
  // In a real implementation, you would:
  // 1. Restore system state from snapshot
  // 2. Revert any actions that were taken after the snapshot
  // 3. Restore system configuration

  console.log(`Rolling back to snapshot ${snapshotId} from ${snapshot.timestamp}`);
}

export async function logAction(
  action: string,
  parameters: Record<string, any>,
  result: 'success' | 'failure'
): Promise<void> {
  const actionLog: ActionLog = {
    id: randomUUID(),
    timestamp: new Date(),
    action,
    parameters,
    result
  };

  actionLogs.push(actionLog);

  // Keep only last 1000 action logs
  if (actionLogs.length > 1000) {
    actionLogs = actionLogs.slice(-1000);
  }
}

export async function verifyBackup(path: string): Promise<boolean> {
  try {
    const { promises: fs } = await import('fs');
    await fs.access(path);
    return true;
  } catch (error) {
    return false;
  }
}

export function getActionLogs(): ActionLog[] {
  return [...actionLogs];
}

export function clearActionLogs(): void {
  actionLogs = [];
}

