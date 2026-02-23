/**
 * System-critical process whitelist
 * These processes should never be flagged as runaway processes
 */

const SYSTEM_CRITICAL_PROCESSES = [
  'WindowServer',
  'kernel_task',
  'launchd',
  'SystemUIServer',
  'Dock',
  'Finder',
  'loginwindow',
  'UserEventAgent',
  'com.apple.WebKit',
  'com.apple.Safari',
  'com.apple.Spotlight',
  'mds',
  'mdworker',
  'mdutil'
];

export interface ProcessInfo {
  pid: number;
  name: string;
  cpu: number;
  memory: number;
  startTime: Date;
  duration: number; // milliseconds
}

export function isSystemCritical(process: ProcessInfo | { name: string }): boolean {
  const processName = process.name.toLowerCase();
  
  return SYSTEM_CRITICAL_PROCESSES.some(critical => 
    processName.includes(critical.toLowerCase())
  );
}

export function getSystemCriticalProcesses(): string[] {
  return [...SYSTEM_CRITICAL_PROCESSES];
}

