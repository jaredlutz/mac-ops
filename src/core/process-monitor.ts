import { execa } from 'execa';
import { isSystemCritical, type ProcessInfo } from '../utils/system-critical.js';

export interface ProcessMonitor {
  detectRunawayProcess(): Promise<ProcessInfo | null>;
  isSystemCritical(process: ProcessInfo): boolean;
  startMonitoring(): void;
  stopMonitoring(): void;
}

const RUNAWAY_CPU_THRESHOLD = 90;
const RUNAWAY_DURATION_MS = 120000; // 2 minutes

let processMonitorInstance: ProcessMonitorImpl | null = null;

class ProcessMonitorImpl implements ProcessMonitor {
  private monitoringInterval: NodeJS.Timeout | null = null;
  private processHistory: Map<number, { startTime: Date; cpu: number }> = new Map();

  async detectRunawayProcess(): Promise<ProcessInfo | null> {
    try {
      const processes = await this.getProcessList();
      
      for (const process of processes) {
        // Check if process exceeds CPU threshold
        if (process.cpu > RUNAWAY_CPU_THRESHOLD) {
          // Check if it's been running for at least 2 minutes
          if (process.duration >= RUNAWAY_DURATION_MS) {
            // Check if it's not a system-critical process
            if (!isSystemCritical(process)) {
              return process;
            }
          }
        }
      }
    } catch (error) {
      console.error('Error detecting runaway process:', error);
    }

    return null;
  }

  isSystemCritical(process: ProcessInfo): boolean {
    return isSystemCritical(process);
  }

  startMonitoring(): void {
    if (this.monitoringInterval) {
      return; // Already monitoring
    }

    // Monitor every 30 seconds
    this.monitoringInterval = setInterval(async () => {
      await this.updateProcessHistory();
    }, 30000);
  }

  stopMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
    this.processHistory.clear();
  }

  private async updateProcessHistory(): Promise<void> {
    try {
      const processes = await this.getProcessList();
      const now = new Date();

      for (const process of processes) {
        if (process.cpu > RUNAWAY_CPU_THRESHOLD) {
          if (!this.processHistory.has(process.pid)) {
            this.processHistory.set(process.pid, {
              startTime: now,
              cpu: process.cpu
            });
          }
        } else {
          this.processHistory.delete(process.pid);
        }
      }
    } catch (error) {
      console.error('Error updating process history:', error);
    }
  }

  private async getProcessList(): Promise<ProcessInfo[]> {
    try {
      // Get process list with CPU, memory, and start time
      const { stdout } = await execa('ps', [
        '-A',
        '-o', 'pid=,pcpu=,pmem=,comm=,etime='
      ]);

      const processes: ProcessInfo[] = [];
      const lines = stdout.split('\n').filter(Boolean);

      for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        if (parts.length < 4) continue;

        const pid = parseInt(parts[0], 10);
        const cpu = parseFloat(parts[1]);
        const memory = parseFloat(parts[2]);
        const name = parts[3];
        const etime = parts.slice(4).join(' '); // Elapsed time

        // Parse elapsed time (format: HH:MM:SS or MM:SS)
        const duration = this.parseElapsedTime(etime);

        processes.push({
          pid,
          name,
          cpu,
          memory,
          startTime: new Date(Date.now() - duration),
          duration
        });
      }

      return processes;
    } catch (error) {
      throw new Error(`Failed to get process list: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private parseElapsedTime(etime: string): number {
    // Parse formats: HH:MM:SS, MM:SS, or SS
    const parts = etime.split(':').map(Number);
    
    if (parts.length === 3) {
      // HH:MM:SS
      return (parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000;
    } else if (parts.length === 2) {
      // MM:SS
      return (parts[0] * 60 + parts[1]) * 1000;
    } else if (parts.length === 1) {
      // SS
      return parts[0] * 1000;
    }
    
    return 0;
  }
}

export function createProcessMonitor(): ProcessMonitor {
  if (!processMonitorInstance) {
    processMonitorInstance = new ProcessMonitorImpl();
  }
  return processMonitorInstance;
}

export function getProcessMonitor(): ProcessMonitor {
  if (!processMonitorInstance) {
    return createProcessMonitor();
  }
  return processMonitorInstance;
}

