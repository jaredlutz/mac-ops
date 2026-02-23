import type { StateMachine } from './state-machine.js';
import type { SystemState } from './state-machine.js';
import type { MetadataRecord } from '../cloud/types.js';
import { CloudClient } from '../cloud/client.js';
import { enhancedSnapshot } from '../metrics.js';
import { getBuildDetector } from './build-detector.js';

export interface SyncConfig {
  neonConnectionString: string;
  upstashQueueUrl: string;
  upstashQueueToken: string;
  inngestEventKey: string;
  inngestBaseUrl: string;
  deviceId: string;
  maxSyncFrequency: number; // 30 seconds
  cpuBackoffThreshold: number; // 95%
}

const SYNC_INTERVALS: Record<SystemState, number> = {
  NORMAL: 3600 * 1000,    // 60 min in milliseconds
  WARNING: 300 * 1000,    // 5 min
  CRITICAL: 30 * 1000,    // 30 sec
  RECOVERY: 900 * 1000     // 15 min
};

let syncEngineInstance: SyncEngineImpl | null = null;

class SyncEngineImpl implements SyncEngine {
  private stateMachine: StateMachine;
  private cloudClient: CloudClient;
  private config: SyncConfig;
  private syncInterval: NodeJS.Timeout | null = null;
  private isPausedFlag: boolean = false;
  private pauseReason: string = '';
  private nextSyncTime: Date | null = null;

  constructor(stateMachine: StateMachine, config: SyncConfig) {
    this.stateMachine = stateMachine;
    this.config = config;
    this.cloudClient = new CloudClient(config);
  }

  start(): void {
    if (this.syncInterval) {
      return; // Already started
    }

    // Initial sync
    this.syncNow();

    // Schedule periodic syncs
    this.scheduleNextSync();
  }

  stop(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
  }

  getCurrentInterval(): number {
    const state = this.stateMachine.getCurrentState();
    return SYNC_INTERVALS[state];
  }

  async syncNow(): Promise<void> {
    if (this.isPausedFlag) {
      return; // Don't sync if paused
    }

    try {
      // Check CPU backoff
      const metrics = await enhancedSnapshot();
      if (metrics.cpuLoad > this.config.cpuBackoffThreshold) {
        this.pause('CPU above backoff threshold');
        return;
      }

      // Check build status (pause unless CRITICAL)
      const buildDetector = getBuildDetector();
      if (buildDetector.isBuildActive() && this.stateMachine.getCurrentState() !== 'CRITICAL') {
        this.pause('Build in progress');
        return;
      }

      // Resume if we were paused for build/CPU
      if (this.isPausedFlag && (this.pauseReason.includes('Build') || this.pauseReason.includes('CPU'))) {
        this.resume();
      }

      // Get current state
      const currentState = this.stateMachine.getCurrentState();

      // Create metadata record
      const metadata: MetadataRecord = {
        deviceId: this.config.deviceId,
        timestamp: new Date(),
        state: currentState,
        cpu: metrics.cpuLoad,
        memory: metrics.memoryPercent || (metrics.memUsedGB / metrics.memTotalGB) * 100,
        diskFree: metrics.diskFreeGB || (metrics.diskUsage ? metrics.diskUsage.total - metrics.diskUsage.used : 0),
        swap: metrics.swapUsedGB
      };

      // Sync to cloud
      await this.cloudClient.syncMetadata(metadata);

      // Schedule next sync
      this.scheduleNextSync();
    } catch (error) {
      console.error('Sync failed:', error);
      // Queue for retry
      const metrics = await enhancedSnapshot();
      const currentState = this.stateMachine.getCurrentState();
      const metadata: MetadataRecord = {
        deviceId: this.config.deviceId,
        timestamp: new Date(),
        state: currentState,
        cpu: metrics.cpuLoad,
        memory: metrics.memoryPercent || (metrics.memUsedGB / metrics.memTotalGB) * 100,
        diskFree: metrics.diskFreeGB || (metrics.diskUsage ? metrics.diskUsage.total - metrics.diskUsage.used : 0),
        swap: metrics.swapUsedGB
      };
      await this.cloudClient.queueForSync(metadata);
    }
  }

  isPaused(): boolean {
    return this.isPausedFlag;
  }

  pause(reason: string): void {
    this.isPausedFlag = true;
    this.pauseReason = reason;
  }

  resume(): void {
    this.isPausedFlag = false;
    this.pauseReason = '';
  }

  async queueForSync(metadata: MetadataRecord): Promise<void> {
    await this.cloudClient.queueForSync(metadata);
  }

  private scheduleNextSync(): void {
    const interval = Math.min(this.getCurrentInterval(), this.config.maxSyncFrequency * 1000);
    this.nextSyncTime = new Date(Date.now() + interval);

    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }

    this.syncInterval = setTimeout(() => {
      this.syncNow();
    }, interval);
  }

  getNextSyncTime(): Date | null {
    return this.nextSyncTime;
  }

  getPauseReason(): string {
    return this.pauseReason;
  }
}

export interface SyncEngine {
  start(): void;
  stop(): void;
  getCurrentInterval(): number;
  syncNow(): Promise<void>;
  isPaused(): boolean;
  pause(reason: string): void;
  resume(): void;
  queueForSync(metadata: MetadataRecord): Promise<void>;
}

export function createSyncEngine(
  stateMachine: StateMachine,
  config: SyncConfig
): SyncEngine {
  if (!syncEngineInstance) {
    syncEngineInstance = new SyncEngineImpl(stateMachine, config);
  }
  return syncEngineInstance;
}

export function getSyncEngine(): SyncEngine | null {
  return syncEngineInstance;
}

