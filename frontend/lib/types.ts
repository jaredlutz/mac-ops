export interface Snapshot {
  cpuLoad: number;
  memUsedGB: number;
  memTotalGB: number;
  swapUsedGB: number;
  windowServerCPU: number;
  diskUsage?: {
    used: number; // Calculated from df: Size - Avail
    total: number; // From df Size column
    percent: number; // (used / total) * 100
    free: number; // From df Avail column
  };
  memoryBreakdown?: {
    activeGB: number;
    wiredGB: number;
    compressedGB: number;
  };
  // Enhanced metrics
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

export interface HealthStatus {
  level: 'good' | 'warning' | 'critical';
  issues: string[];
}

export interface StatusResponse {
  timestamp: string;
  snapshot: Snapshot;
  health: HealthStatus;
}

export interface DiskItem {
  path: string;
  size: number;
  type: 'file' | 'directory';
}

export interface CategoryBreakdown {
  category: string;
  size: number;
  items: DiskItem[];
  percentage: number;
}

export interface DiskAnalysis {
  totalSize: number;
  largestFiles: DiskItem[];
  largestDirectories: DiskItem[];
  categories: CategoryBreakdown[];
  summary: {
    totalFiles: number;
    totalDirectories: number;
  };
}

export interface ApiResponse<T = any> {
  success: boolean;
  error?: string;
  [key: string]: any;
}

export type SystemState = 'NORMAL' | 'WARNING' | 'CRITICAL' | 'RECOVERY';

export interface StateTransition {
  from: SystemState;
  to: SystemState;
  timestamp: Date;
  reason: string;
}

export interface StateResponse {
  currentState: SystemState;
  stateDuration: number;
  lastTransition: StateTransition | null;
  syncInterval: number | null;
  nextSyncTime: Date | null;
}

export interface SyncIntervalResponse {
  currentInterval: number | null;
  state: SystemState;
  isPaused: boolean;
  pauseReason: string | null;
  nextSyncTime: Date | null;
}

export interface StateHistoryResponse {
  transitions: StateTransition[];
  total: number;
}

export interface ActionRunResponse {
  success: boolean;
  snapshotId: string;
  result: any;
  rollbackAvailable: boolean;
}

export interface SnapshotRollbackResponse {
  success: boolean;
  rolledBackTo: string;
  actionsReverted: string[];
}

