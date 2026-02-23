import { execa } from 'execa';
import { promises as fs } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

export interface BuildState {
  isBuilding: boolean;
  buildType?: 'xcode' | 'npm' | 'make' | 'other';
  startTime?: Date;
  cacheSize?: number; // bytes
  cacheGrowthRate?: number; // bytes/hour
  ioRate?: number; // bytes/second
}

const BUILD_PROCESSES = [
  'xcodebuild',
  'npm',
  'node',
  'make',
  'cmake',
  'gradle',
  'maven',
  'cargo',
  'go build'
];

const BUILD_DIRECTORIES = [
  'node_modules',
  'build',
  'dist',
  'DerivedData',
  '.next',
  'target',
  'bin',
  'obj'
];

const BUILD_CACHE_SURGE_SIZE = 5 * 1024 * 1024 * 1024; // 5GB/hr
const BUILD_CACHE_SURGE_IO_RATE = 100 * 1024 * 1024; // 100MB/s
const BUILD_CACHE_SURGE_IO_DURATION = 5 * 60 * 1000; // 5 minutes

let buildDetectorInstance: BuildDetectorImpl | null = null;

class BuildDetectorImpl implements BuildDetector {
  private buildState: BuildState = { isBuilding: false };
  private monitoringInterval: NodeJS.Timeout | null = null;
  private cacheSizeHistory: Array<{ timestamp: Date; size: number }> = [];
  private ioRateHistory: Array<{ timestamp: Date; rate: number }> = [];

  getBuildState(): BuildState {
    return { ...this.buildState };
  }

  isBuildActive(): boolean {
    return this.buildState.isBuilding || false;
  }

  getCacheSurge(): boolean {
    // Check if both size growth AND I/O spike conditions are met
    const sizeSurge = (this.buildState.cacheGrowthRate || 0) > BUILD_CACHE_SURGE_SIZE;
    const ioSurge = this.checkIOSurge();
    return sizeSurge && ioSurge;
  }

  startMonitoring(): void {
    if (this.monitoringInterval) {
      return; // Already monitoring
    }

    // Monitor every 30 seconds
    this.monitoringInterval = setInterval(async () => {
      await this.updateBuildState();
    }, 30000);
  }

  stopMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
  }

  private async updateBuildState(): Promise<void> {
    const isBuilding = await this.detectBuildProcesses();
    const buildType = await this.detectBuildType();
    const cacheSize = await this.calculateCacheSize();
    const ioRate = await this.measureIORate();

    // Update cache size history
    this.cacheSizeHistory.push({
      timestamp: new Date(),
      size: cacheSize
    });

    // Keep only last hour of history
    const oneHourAgo = Date.now() - 3600000;
    this.cacheSizeHistory = this.cacheSizeHistory.filter(
      entry => entry.timestamp.getTime() > oneHourAgo
    );

    // Calculate growth rate
    const growthRate = this.calculateGrowthRate();

    // Update I/O rate history
    this.ioRateHistory.push({
      timestamp: new Date(),
      rate: ioRate
    });

    // Keep only last 5 minutes of I/O history
    const fiveMinutesAgo = Date.now() - BUILD_CACHE_SURGE_IO_DURATION;
    this.ioRateHistory = this.ioRateHistory.filter(
      entry => entry.timestamp.getTime() > fiveMinutesAgo
    );

    if (isBuilding && !this.buildState.isBuilding) {
      this.buildState.startTime = new Date();
    }

    this.buildState = {
      isBuilding,
      buildType,
      startTime: this.buildState.startTime,
      cacheSize,
      cacheGrowthRate: growthRate,
      ioRate
    };
  }

  private async detectBuildProcesses(): Promise<boolean> {
    try {
      const { stdout } = await execa('ps', ['-A', '-o', 'comm=']);
      const processes = stdout.toLowerCase();

      return BUILD_PROCESSES.some(proc => 
        processes.includes(proc.toLowerCase())
      );
    } catch (error) {
      return false;
    }
  }

  private async detectBuildType(): Promise<BuildState['buildType']> {
    try {
      const { stdout } = await execa('ps', ['-A', '-o', 'comm=']);
      const processes = stdout.toLowerCase();

      if (processes.includes('xcodebuild')) {
        return 'xcode';
      }
      if (processes.includes('npm') || processes.includes('node')) {
        return 'npm';
      }
      if (processes.includes('make')) {
        return 'make';
      }
      if (BUILD_PROCESSES.some(proc => processes.includes(proc.toLowerCase()))) {
        return 'other';
      }
    } catch (error) {
      // Ignore
    }

    return undefined;
  }

  private async calculateCacheSize(): Promise<number> {
    let totalSize = 0;
    const searchPaths = [
      join(homedir(), 'Library', 'Developer', 'Xcode', 'DerivedData'),
      join(homedir(), 'node_modules'),
      join(process.cwd(), 'node_modules'),
      join(process.cwd(), 'build'),
      join(process.cwd(), 'dist'),
      join(process.cwd(), '.next')
    ];

    for (const path of searchPaths) {
      try {
        const size = await this.getDirectorySize(path);
        totalSize += size;
      } catch (error) {
        // Directory doesn't exist or not accessible
        continue;
      }
    }

    return totalSize;
  }

  private async getDirectorySize(dirPath: string): Promise<number> {
    try {
      const { stdout } = await execa('du', ['-sk', dirPath]);
      const sizeKB = parseInt(stdout.split('\t')[0], 10);
      return sizeKB * 1024; // Convert to bytes
    } catch (error) {
      return 0;
    }
  }

  private calculateGrowthRate(): number {
    if (this.cacheSizeHistory.length < 2) {
      return 0;
    }

    const oldest = this.cacheSizeHistory[0];
    const newest = this.cacheSizeHistory[this.cacheSizeHistory.length - 1];
    const timeDiff = newest.timestamp.getTime() - oldest.timestamp.getTime();
    const sizeDiff = newest.size - oldest.size;

    if (timeDiff === 0) {
      return 0;
    }

    // Convert to bytes per hour
    return (sizeDiff / timeDiff) * 3600000;
  }

  private async measureIORate(): Promise<number> {
    // Simplified I/O rate measurement
    // In a real implementation, you'd use iostat or similar
    // For now, return 0 as placeholder
    return 0;
  }

  private checkIOSurge(): boolean {
    if (this.ioRateHistory.length === 0) {
      return false;
    }

    // Check if average I/O rate over last 5 minutes exceeds threshold
    const recentRates = this.ioRateHistory.filter(
      entry => entry.timestamp.getTime() > Date.now() - BUILD_CACHE_SURGE_IO_DURATION
    );

    if (recentRates.length === 0) {
      return false;
    }

    const avgRate = recentRates.reduce((sum, entry) => sum + entry.rate, 0) / recentRates.length;
    return avgRate > BUILD_CACHE_SURGE_IO_RATE;
  }
}

export interface BuildDetector {
  getBuildState(): BuildState;
  isBuildActive(): boolean;
  getCacheSurge(): boolean;
  startMonitoring(): void;
  stopMonitoring(): void;
}

export function createBuildDetector(): BuildDetector {
  if (!buildDetectorInstance) {
    buildDetectorInstance = new BuildDetectorImpl();
  }
  return buildDetectorInstance;
}

export function getBuildDetector(): BuildDetector {
  if (!buildDetectorInstance) {
    return createBuildDetector();
  }
  return buildDetectorInstance;
}

