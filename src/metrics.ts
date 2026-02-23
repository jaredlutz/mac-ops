import si from 'systeminformation';
import { execa } from 'execa';
import { getProcessMonitor } from './core/process-monitor.js';
import { getBuildDetector } from './core/build-detector.js';
import { getDiskTracker } from './core/disk-tracker.js';
import { findUncommittedRepos } from './utils/git-detector.js';

export type Snapshot = {
  cpuLoad: number;
  memUsedGB: number; // Real used: active + wired + compressed + swap
  memTotalGB: number;
  swapUsedGB: number;
  windowServerCPU: number;
  diskUsage?: {
    used: number; // Calculated from df: Size - Avail
    total: number; // From df Size column
    percent: number; // (used / total) * 100
    free: number; // From df Avail column
  };
  // Memory breakdown (optional, available when vm_stat succeeds)
  memoryBreakdown?: {
    activeGB: number;
    wiredGB: number;
    compressedGB: number;
  };
};

export interface EnhancedSnapshot extends Snapshot {
  memoryPercent?: number;
  diskFreeGB?: number;
  diskFreePercent?: number;
  diskGrowthRate?: number; // bytes/hour
  buildCacheSize?: number; // bytes
  buildCacheGrowthRate?: number; // bytes/hour
  buildIoRate?: number; // bytes/second
  uncommittedRepos?: number;
  runawayProcess?: {
    pid: number;
    name: string;
    cpu: number;
    duration: number;
  } | null;
  buildCacheSurge?: boolean;
  isBuilding?: boolean;
  buildType?: string;
}

/**
 * Parse vm_stat output to get memory statistics
 */
async function getMemoryStats(): Promise<{
  totalGB: number;
  usedGB: number;
  swapUsedGB: number;
  activeGB: number;
  wiredGB: number;
  compressedGB: number;
}> {
  try {
    // Get total memory
    const { stdout: memsizeOutput } = await execa('sysctl', ['-n', 'hw.memsize']);
    const totalBytes = parseInt(memsizeOutput.trim(), 10);
    const totalGB = totalBytes / (1024 ** 3);

    // Get swap usage
    const { stdout: swapOutput } = await execa('sysctl', ['-n', 'vm.swapusage']);
    // Format: total = 4096.00M  used = 2367.25M  free = 1728.75M
    const swapMatch = swapOutput.match(/used\s*=\s*([\d.]+)([KMGT]?)/i);
    let swapUsedGB = 0;
    if (swapMatch) {
      const swapValue = parseFloat(swapMatch[1]);
      const swapUnit = swapMatch[2].toUpperCase();
      if (swapUnit === 'M') {
        swapUsedGB = swapValue / 1024;
      } else if (swapUnit === 'G') {
        swapUsedGB = swapValue;
      } else if (swapUnit === 'K') {
        swapUsedGB = swapValue / (1024 * 1024);
      } else {
        swapUsedGB = swapValue / (1024 ** 3);
      }
    }

    // Get vm_stat output
    const { stdout: vmStatOutput } = await execa('vm_stat');
    const lines = vmStatOutput.split('\n');

    // Parse page size (usually 16384 bytes on macOS)
    const pageSizeMatch = vmStatOutput.match(/page size of (\d+) bytes/i);
    const pageSize = pageSizeMatch ? parseInt(pageSizeMatch[1], 10) : 16384;

    // Parse memory pages
    let activePages = 0;
    let wiredPages = 0;
    let compressedPages = 0;

    for (const line of lines) {
      const activeMatch = line.match(/Pages active:\s*(\d+)/i);
      if (activeMatch) {
        activePages = parseInt(activeMatch[1].replace(/\./g, ''), 10);
      }

      const wiredMatch = line.match(/Pages wired down:\s*(\d+)/i);
      if (wiredMatch) {
        wiredPages = parseInt(wiredMatch[1].replace(/\./g, ''), 10);
      }

      const compressedMatch = line.match(/Pages occupied by compressor:\s*(\d+)/i);
      if (compressedMatch) {
        compressedPages = parseInt(compressedMatch[1].replace(/\./g, ''), 10);
      }
    }

    // Calculate real used memory: active + wired + compressed + swap
    const totalUsedPages = activePages + wiredPages + compressedPages;
    const totalUsedBytes = totalUsedPages * pageSize;
    const totalUsedGB = totalUsedBytes / (1024 ** 3);
    const realUsedGB = totalUsedGB + swapUsedGB;

    // Calculate individual components
    const activeGB = (activePages * pageSize) / (1024 ** 3);
    const wiredGB = (wiredPages * pageSize) / (1024 ** 3);
    const compressedGB = (compressedPages * pageSize) / (1024 ** 3);

    return {
      totalGB: +(totalGB.toFixed(1)),
      usedGB: +(realUsedGB.toFixed(1)),
      swapUsedGB: +(swapUsedGB.toFixed(2)),
      activeGB: +(activeGB.toFixed(2)),
      wiredGB: +(wiredGB.toFixed(2)),
      compressedGB: +(compressedGB.toFixed(2))
    };
  } catch (error) {
    // Fallback to systeminformation
    const mem = await si.mem();
    return {
      totalGB: +(mem.total / 1e9).toFixed(1),
      usedGB: +((mem.active + (mem.swaptotal - mem.swapfree)) / 1e9).toFixed(1),
      swapUsedGB: +((mem.swaptotal - mem.swapfree) / 1e9).toFixed(2),
      activeGB: +(mem.active / 1e9).toFixed(2),
      wiredGB: 0, // Not available in fallback
      compressedGB: 0 // Not available in fallback
    };
  }
}

/**
 * Parse df -k / output to get accurate disk usage
 */
async function getDiskStats(): Promise<{
  used: number;
  total: number;
  percent: number;
  free: number;
} | null> {
  try {
    const { stdout } = await execa('df', ['-k', '/']);
    const lines = stdout.trim().split('\n');
    
    if (lines.length < 2) {
      return null;
    }

    // Parse data line: df uses variable spacing, so we need to parse carefully
    // Format: Filesystem  1024-blocks      Used Available Capacity iused     ifree %iused  Mounted on
    // Example: /dev/disk3s1s1   971350180  10997864  21538500    34%  425955 215385000    0%   /
    const dataLine = lines[1];
    
    // Split by whitespace and filter out empty strings
    const parts = dataLine.trim().split(/\s+/).filter(p => p.length > 0);
    
    // Column order: Filesystem, 1024-blocks, Used, Available, Capacity, ...
    // We need: 1024-blocks (index 1), Used (index 2), Available (index 3)
    if (parts.length < 4) {
      return null;
    }
    
    const totalKB = parseInt(parts[1].replace(/,/g, ''), 10);
    const usedKB = parseInt(parts[2].replace(/,/g, ''), 10);
    const availKB = parseInt(parts[3].replace(/,/g, ''), 10);
    
    if (isNaN(totalKB) || isNaN(usedKB) || isNaN(availKB)) {
      return null;
    }

    // Use the Size column (1024-blocks) as total, Used column as used, Avail as free
    // Convert to GB using base-1000 (decimal) to match df -H output
    // df -H uses: 1KB = 1000 bytes, 1MB = 1000 KB, 1GB = 1000 MB
    const totalGB = totalKB / (1000 * 1000);
    const usedGB = usedKB / (1000 * 1000);
    const freeGB = availKB / (1000 * 1000);
    const percent = (usedKB / totalKB) * 100;
    
    return {
      used: +(usedGB.toFixed(1)),
      total: +(totalGB.toFixed(1)),
      percent: +(percent.toFixed(1)),
      free: +(freeGB.toFixed(1))
    };
  } catch (error) {
    console.error('Failed to get disk stats:', error);
    return null;
  }
}

export async function snapshot(): Promise<Snapshot> {
  try {
    // Get CPU load
    const cpu = await si.currentLoad();

    // Best-effort WindowServer CPU
    let wsCpu = 0;
    try {
      const { stdout } = await execa('bash', ['-lc',
        `ps -A -o %cpu,comm | grep '[W]indowServer' | awk '{print $1}' | head -n1 || echo 0`
      ]);
      wsCpu = parseFloat(stdout) || 0;
    } catch (error) {
      console.warn('Warning: Could not get WindowServer CPU usage');
    }

    // Get accurate memory stats using vm_stat
    const memStats = await getMemoryStats();

    // Get accurate disk stats using df
    const diskStats = await getDiskStats();

    const result: Snapshot = {
      cpuLoad: Math.round(cpu.currentLoad),
      memUsedGB: memStats.usedGB,
      memTotalGB: memStats.totalGB,
      swapUsedGB: memStats.swapUsedGB,
      windowServerCPU: wsCpu
    };

    // Add memory breakdown if available
    if (memStats.activeGB > 0 || memStats.wiredGB > 0 || memStats.compressedGB > 0) {
      result.memoryBreakdown = {
        activeGB: memStats.activeGB,
        wiredGB: memStats.wiredGB,
        compressedGB: memStats.compressedGB
      };
    }

    // Add disk usage if available
    if (diskStats) {
      result.diskUsage = diskStats;
    }

    return result;
  } catch (error) {
    throw new Error(`Failed to collect system metrics: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

export async function enhancedSnapshot(): Promise<EnhancedSnapshot> {
  const baseSnapshot = await snapshot();
  const enhanced: EnhancedSnapshot = { ...baseSnapshot };

  // Calculate memory percentage
  enhanced.memoryPercent = (baseSnapshot.memUsedGB / baseSnapshot.memTotalGB) * 100;

  // Calculate disk free space (use accurate free from df)
  if (baseSnapshot.diskUsage) {
    enhanced.diskFreeGB = baseSnapshot.diskUsage.free || (baseSnapshot.diskUsage.total - baseSnapshot.diskUsage.used);
    enhanced.diskFreePercent = 100 - baseSnapshot.diskUsage.percent;
  }

  // Get disk growth rate
  try {
    const diskTracker = getDiskTracker();
    enhanced.diskGrowthRate = diskTracker.getGrowthRate();
  } catch (error) {
    // Disk tracker not available
  }

  // Get build state
  try {
    const buildDetector = getBuildDetector();
    const buildState = buildDetector.getBuildState();
    enhanced.isBuilding = buildState.isBuilding;
    enhanced.buildType = buildState.buildType;
    enhanced.buildCacheSize = buildState.cacheSize;
    enhanced.buildCacheGrowthRate = buildState.cacheGrowthRate;
    enhanced.buildIoRate = buildState.ioRate;
    enhanced.buildCacheSurge = buildDetector.getCacheSurge();
  } catch (error) {
    // Build detector not available
  }

  // Detect runaway process
  try {
    const processMonitor = getProcessMonitor();
    const runawayProcess = await processMonitor.detectRunawayProcess();
    if (runawayProcess) {
      enhanced.runawayProcess = {
        pid: runawayProcess.pid,
        name: runawayProcess.name,
        cpu: runawayProcess.cpu,
        duration: runawayProcess.duration
      };
    } else {
      enhanced.runawayProcess = null;
    }
  } catch (error) {
    enhanced.runawayProcess = null;
  }

  // Count uncommitted repos
  try {
    const repos = await findUncommittedRepos();
    enhanced.uncommittedRepos = repos.filter(r => r.hasUncommittedChanges).length;
  } catch (error) {
    enhanced.uncommittedRepos = 0;
  }

  return enhanced;
}

export function getHealthStatus(snapshot: Snapshot): {
  level: 'good' | 'warning' | 'critical';
  issues: string[];
} {
  const issues: string[] = [];
  let level: 'good' | 'warning' | 'critical' = 'good';

  if (snapshot.cpuLoad > 90) {
    issues.push(`High CPU usage: ${snapshot.cpuLoad}%`);
    level = 'critical';
  } else if (snapshot.cpuLoad > 80) {
    issues.push(`Elevated CPU usage: ${snapshot.cpuLoad}%`);
    level = 'warning';
  }

  if (snapshot.windowServerCPU > 50) {
    issues.push(`High WindowServer CPU: ${snapshot.windowServerCPU}%`);
    level = level === 'critical' ? 'critical' : 'warning';
  } else if (snapshot.windowServerCPU > 30) {
    issues.push(`Elevated WindowServer CPU: ${snapshot.windowServerCPU}%`);
    level = level === 'critical' ? 'critical' : 'warning';
  }

  // Swap thresholds: > 2GB = critical, > 1GB = warning
  if (snapshot.swapUsedGB > 2) {
    issues.push(`High swap usage: ${snapshot.swapUsedGB.toFixed(2)} GB`);
    level = 'critical';
  } else if (snapshot.swapUsedGB > 1) {
    issues.push(`Swap usage detected: ${snapshot.swapUsedGB.toFixed(2)} GB`);
    level = level === 'critical' ? 'critical' : 'warning';
  }

  // Use free space for health checks if available (more accurate)
  if (snapshot.diskUsage) {
    const freeGB = snapshot.diskUsage.free !== undefined 
      ? snapshot.diskUsage.free 
      : snapshot.diskUsage.total - snapshot.diskUsage.used;
    
    if (freeGB < 2) {
      issues.push(`Critical disk space: ${freeGB.toFixed(1)} GB free`);
      level = 'critical';
    } else if (freeGB < 10) {
      issues.push(`Low disk space: ${freeGB.toFixed(1)} GB free`);
      level = level === 'critical' ? 'critical' : 'warning';
    } else if (snapshot.diskUsage.percent > 95) {
      issues.push(`Critical disk usage: ${snapshot.diskUsage.percent}%`);
      level = 'critical';
    } else if (snapshot.diskUsage.percent > 85) {
      issues.push(`High disk usage: ${snapshot.diskUsage.percent}%`);
      level = level === 'critical' ? 'critical' : 'warning';
    }
  }

  return { level, issues };
}
