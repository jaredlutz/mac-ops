import { promises as fs } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import si from 'systeminformation';

export interface DiskGrowthMetrics {
  currentFree: number; // bytes
  growthRate: number; // bytes/hour
  oneHourAgo: number; // bytes free
  isGrowing: boolean;
}

const DISK_GROWTH_WARNING_THRESHOLD = 2 * 1024 * 1024 * 1024; // 2GB/hr

let diskTrackerInstance: DiskTrackerImpl | null = null;

class DiskTrackerImpl implements DiskTracker {
  private snapshotHistory: Array<{ timestamp: Date; freeBytes: number }> = [];
  private monitoringInterval: NodeJS.Timeout | null = null;

  async getGrowthMetrics(): Promise<DiskGrowthMetrics> {
    const currentFree = await this.getCurrentFreeSpace();
    const growthRate = this.calculateGrowthRate();
    const oneHourAgo = this.getFreeSpaceOneHourAgo();

    return {
      currentFree,
      growthRate,
      oneHourAgo,
      isGrowing: growthRate > 0
    };
  }

  async recordSnapshot(): Promise<void> {
    const freeBytes = await this.getCurrentFreeSpace();
    this.snapshotHistory.push({
      timestamp: new Date(),
      freeBytes
    });

    // Keep only last 24 hours of history
    const oneDayAgo = Date.now() - 24 * 3600000;
    this.snapshotHistory = this.snapshotHistory.filter(
      entry => entry.timestamp.getTime() > oneDayAgo
    );
  }

  getGrowthRate(): number {
    return this.calculateGrowthRate();
  }

  startMonitoring(): void {
    if (this.monitoringInterval) {
      return; // Already monitoring
    }

    // Record initial snapshot
    this.recordSnapshot();

    // Monitor every 5 minutes
    this.monitoringInterval = setInterval(async () => {
      await this.recordSnapshot();
    }, 5 * 60000);
  }

  stopMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
  }

  private async getCurrentFreeSpace(): Promise<number> {
    try {
      const disks = await si.fsSize();
      const rootDisk = disks.find(d => d.mount === '/') || disks[0];
      if (rootDisk) {
        return rootDisk.available;
      }
    } catch (error) {
      console.error('Error getting disk space:', error);
    }
    return 0;
  }

  private calculateGrowthRate(): number {
    if (this.snapshotHistory.length < 2) {
      return 0;
    }

    // Use rolling window: compare oldest and newest entries
    const oldest = this.snapshotHistory[0];
    const newest = this.snapshotHistory[this.snapshotHistory.length - 1];
    const timeDiff = newest.timestamp.getTime() - oldest.timestamp.getTime();
    const spaceDiff = oldest.freeBytes - newest.freeBytes; // Negative if growing

    if (timeDiff === 0) {
      return 0;
    }

    // Convert to bytes per hour (positive = disk shrinking/growing usage)
    return (spaceDiff / timeDiff) * 3600000;
  }

  private getFreeSpaceOneHourAgo(): number {
    const oneHourAgo = Date.now() - 3600000;
    const entry = this.snapshotHistory.find(
      e => e.timestamp.getTime() <= oneHourAgo
    );
    return entry ? entry.freeBytes : 0;
  }
}

export interface DiskTracker {
  getGrowthMetrics(): Promise<DiskGrowthMetrics>;
  recordSnapshot(): Promise<void>;
  getGrowthRate(): number;
  startMonitoring(): void;
  stopMonitoring(): void;
}

export function createDiskTracker(): DiskTracker {
  if (!diskTrackerInstance) {
    diskTrackerInstance = new DiskTrackerImpl();
  }
  return diskTrackerInstance;
}

export function getDiskTracker(): DiskTracker {
  if (!diskTrackerInstance) {
    return createDiskTracker();
  }
  return diskTrackerInstance;
}

