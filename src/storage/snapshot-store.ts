import { promises as fs } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { randomUUID } from 'crypto';
import type { Snapshot } from '../core/safety.js';

const SNAPSHOT_DIR = process.env.SNAPSHOT_DIR || join(homedir(), '.mac-ops', 'snapshots');
const MAX_SNAPSHOTS = parseInt(process.env.MAX_SNAPSHOTS || '100', 10);

let snapshotStoreInstance: SnapshotStore | null = null;

export class SnapshotStore {
  private snapshotDir: string;
  private maxSnapshots: number;

  constructor(snapshotDir: string = SNAPSHOT_DIR, maxSnapshots: number = MAX_SNAPSHOTS) {
    this.snapshotDir = snapshotDir;
    this.maxSnapshots = maxSnapshots;
  }

  async ensureDir(): Promise<void> {
    try {
      await fs.mkdir(this.snapshotDir, { recursive: true });
    } catch (error) {
      // Directory might already exist
    }
  }

  async saveSnapshot(snapshot: Snapshot): Promise<void> {
    await this.ensureDir();
    const filePath = join(this.snapshotDir, `${snapshot.id}.json`);
    
    await fs.writeFile(
      filePath,
      JSON.stringify({
        ...snapshot,
        timestamp: snapshot.timestamp.toISOString(),
        actions: snapshot.actions.map(a => ({
          ...a,
          timestamp: a.timestamp.toISOString()
        }))
      }, null, 2),
      'utf-8'
    );

    // Cleanup old snapshots
    await this.cleanupOldSnapshots();
  }

  async loadSnapshot(snapshotId: string): Promise<Snapshot | null> {
    try {
      const filePath = join(this.snapshotDir, `${snapshotId}.json`);
      const data = JSON.parse(await fs.readFile(filePath, 'utf-8'));
      
      return {
        ...data,
        timestamp: new Date(data.timestamp),
        actions: data.actions.map((a: any) => ({
          ...a,
          timestamp: new Date(a.timestamp)
        }))
      };
    } catch (error) {
      return null;
    }
  }

  async listSnapshots(): Promise<Snapshot[]> {
    try {
      await this.ensureDir();
      const files = await fs.readdir(this.snapshotDir);
      const snapshots: Snapshot[] = [];

      for (const file of files) {
        if (file.endsWith('.json')) {
          const snapshotId = file.replace('.json', '');
          const snapshot = await this.loadSnapshot(snapshotId);
          if (snapshot) {
            snapshots.push(snapshot);
          }
        }
      }

      return snapshots.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    } catch (error) {
      return [];
    }
  }

  async deleteSnapshot(snapshotId: string): Promise<void> {
    try {
      const filePath = join(this.snapshotDir, `${snapshotId}.json`);
      await fs.unlink(filePath);
    } catch (error) {
      // File doesn't exist, ignore
    }
  }

  private async cleanupOldSnapshots(): Promise<void> {
    const snapshots = await this.listSnapshots();
    if (snapshots.length > this.maxSnapshots) {
      const toDelete = snapshots.slice(this.maxSnapshots);
      for (const snapshot of toDelete) {
        await this.deleteSnapshot(snapshot.id);
      }
    }
  }

  generateSnapshotId(): string {
    return randomUUID();
  }
}

export function getSnapshotStore(): SnapshotStore {
  if (!snapshotStoreInstance) {
    snapshotStoreInstance = new SnapshotStore();
  }
  return snapshotStoreInstance;
}

