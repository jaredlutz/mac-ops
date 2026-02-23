import type { EnhancedSnapshot } from '../metrics.js';
import type { SystemState } from './state-machine.js';

export type { SystemState };

export interface StateTransition {
  from: SystemState;
  to: SystemState;
  timestamp: Date;
  reason: string;
  metrics: EnhancedSnapshot;
}

export interface StateMachineConfig {
  thresholds: ThresholdRules;
  syncIntervals: Record<SystemState, number>;
  recoveryStabilityDuration: number; // 5 minutes in milliseconds
  historyRetentionDays: number;
}

export interface StateHistoryEntry {
  timestamp: Date;
  state: SystemState;
  duration: number; // milliseconds in this state
  reason: string;
  metrics: EnhancedSnapshot;
}

export interface ThresholdRules {
  normal: ThresholdCondition[];
  warning: ThresholdCondition[];
  critical: ThresholdCondition[];
  recovery: ThresholdCondition[];
}

export interface ThresholdCondition {
  metric: string;
  operator: 'gt' | 'lt' | 'gte' | 'lte' | 'eq';
  value: number;
  duration?: number; // seconds
}

export interface PersistedState {
  state: SystemState;
  stateStartTime: Date;
  lastTransition: StateTransition | null;
}

