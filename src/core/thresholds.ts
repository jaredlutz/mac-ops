import type { EnhancedSnapshot } from '../metrics.js';
import type { SystemState } from './state-machine.js';
import type { ThresholdRules, ThresholdCondition } from './types.js';

const DEFAULT_THRESHOLDS: ThresholdRules = {
  normal: [
    { metric: 'cpuLoad', operator: 'lt', value: 50 },
    { metric: 'memoryPercent', operator: 'lt', value: 75 },
    { metric: 'diskFreePercent', operator: 'gt', value: 15 },
    { metric: 'swapUsedGB', operator: 'lt', value: 1 }
  ],
  warning: [
    { metric: 'cpuLoad', operator: 'gt', value: 70, duration: 60 },
    { metric: 'memoryPercent', operator: 'gt', value: 85 },
    { metric: 'diskFreePercent', operator: 'lt', value: 10 },
    { metric: 'swapUsedGB', operator: 'gt', value: 2 },
    { metric: 'diskGrowthRate', operator: 'gt', value: 2 * 1024 * 1024 * 1024 }, // 2GB/hr
    { metric: 'uncommittedRepos', operator: 'gt', value: 0 }
  ],
  critical: [
    { metric: 'cpuLoad', operator: 'gt', value: 90, duration: 120 },
    { metric: 'swapUsedGB', operator: 'gt', value: 4 },
    { metric: 'diskFreeGB', operator: 'lt', value: 2 },
    { metric: 'runawayProcess', operator: 'eq', value: 1 },
    { metric: 'buildCacheSurge', operator: 'eq', value: 1 }
  ],
  recovery: [
    // Recovery: NO thresholds breached
    // This is evaluated as the absence of warning/critical conditions
  ]
};

export function evaluateThresholds(
  metrics: EnhancedSnapshot,
  state: SystemState,
  thresholds: ThresholdRules = DEFAULT_THRESHOLDS
): { breached: boolean; conditions: string[] } {
  const conditions: string[] = [];
  let breached = false;

  const stateKey = state.toLowerCase() as keyof ThresholdRules;
  const rules = thresholds[stateKey];
  if (!rules || rules.length === 0) {
    // Recovery state: check that no warning/critical conditions are met
    const warningBreached = evaluateThresholds(metrics, 'WARNING', thresholds).breached;
    const criticalBreached = evaluateThresholds(metrics, 'CRITICAL', thresholds).breached;
    return {
      breached: warningBreached || criticalBreached,
      conditions: warningBreached || criticalBreached ? ['Warning or critical conditions still present'] : []
    };
  }

  for (const condition of rules) {
    const value = getMetricValue(metrics, condition.metric);
    if (value === null || value === undefined) {
      continue; // Skip if metric not available
    }

    const matches = evaluateCondition(value, condition);
    if (matches) {
      breached = true;
      conditions.push(
        `${condition.metric} ${condition.operator} ${condition.value}${condition.duration ? ` (for ${condition.duration}s)` : ''}`
      );
    }
  }

  return { breached, conditions };
}

function getMetricValue(metrics: EnhancedSnapshot, metric: string): number | null {
  switch (metric) {
    case 'cpuLoad':
      return metrics.cpuLoad;
    case 'memoryPercent':
      return metrics.memoryPercent ?? (metrics.memUsedGB / metrics.memTotalGB) * 100;
    case 'diskFreePercent':
      return metrics.diskUsage ? 100 - metrics.diskUsage.percent : null;
    case 'diskFreeGB':
      return metrics.diskUsage ? metrics.diskUsage.total - metrics.diskUsage.used : null;
    case 'swapUsedGB':
      return metrics.swapUsedGB;
    case 'diskGrowthRate':
      return metrics.diskGrowthRate ?? null;
    case 'uncommittedRepos':
      return metrics.uncommittedRepos ?? 0;
    case 'runawayProcess':
      return metrics.runawayProcess ? 1 : 0;
    case 'buildCacheSurge':
      return metrics.buildCacheSurge ? 1 : 0;
    default:
      return null;
  }
}

function evaluateCondition(value: number, condition: ThresholdCondition): boolean {
  switch (condition.operator) {
    case 'gt':
      return value > condition.value;
    case 'lt':
      return value < condition.value;
    case 'gte':
      return value >= condition.value;
    case 'lte':
      return value <= condition.value;
    case 'eq':
      return value === condition.value;
    default:
      return false;
  }
}

export function determineState(
  metrics: EnhancedSnapshot,
  currentState: SystemState,
  thresholds: ThresholdRules = DEFAULT_THRESHOLDS
): SystemState {
  // Check critical conditions first
  const criticalCheck = evaluateThresholds(metrics, 'CRITICAL', thresholds);
  if (criticalCheck.breached) {
    return 'CRITICAL';
  }

  // Check warning conditions
  const warningCheck = evaluateThresholds(metrics, 'WARNING', thresholds);
  if (warningCheck.breached) {
    return 'WARNING';
  }

  // If in RECOVERY, check stability period
  if (currentState === 'RECOVERY') {
    const recoveryCheck = evaluateThresholds(metrics, 'RECOVERY', thresholds);
    if (!recoveryCheck.breached) {
      // Still in recovery, need stability period check (handled by state machine)
      return 'RECOVERY';
    }
  }

  // Check normal conditions
  const normalCheck = evaluateThresholds(metrics, 'NORMAL', thresholds);
  if (normalCheck.breached) {
    // Conditions not met for normal, but not warning/critical
    // Stay in current state or move to warning
    return currentState === 'NORMAL' ? 'WARNING' : currentState;
  }

  // All conditions met for normal
  if (currentState === 'RECOVERY') {
    // Recovery requires stability period (handled by state machine)
    return 'RECOVERY';
  }

  return 'NORMAL';
}

export function getThresholds(): ThresholdRules {
  return DEFAULT_THRESHOLDS;
}

