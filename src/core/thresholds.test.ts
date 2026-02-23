import { describe, it, expect } from 'vitest';
import { evaluateThresholds, determineState } from './thresholds.js';
import type { EnhancedSnapshot } from '../metrics.js';

function mockSnapshot(overrides: Partial<EnhancedSnapshot> = {}): EnhancedSnapshot {
  return {
    cpuLoad: 30,
    memUsedGB: 4,
    memTotalGB: 16,
    swapUsedGB: 0,
    windowServerCPU: 5,
    diskUsage: { used: 100, total: 500, percent: 20, free: 400 },
    ...overrides
  };
}

describe('evaluateThresholds', () => {
  it('breaches WARNING when CPU > 70', () => {
    const metrics = mockSnapshot({ cpuLoad: 85 });
    const result = evaluateThresholds(metrics, 'WARNING');
    expect(result.breached).toBe(true);
    expect(result.conditions.some(c => c.includes('cpuLoad'))).toBe(true);
  });

  it('breaches CRITICAL when swapUsedGB > 4', () => {
    const metrics = mockSnapshot({ swapUsedGB: 5 });
    const result = evaluateThresholds(metrics, 'CRITICAL');
    expect(result.breached).toBe(true);
    expect(result.conditions.some(c => c.includes('swapUsedGB'))).toBe(true);
  });

  it('breaches CRITICAL when diskFreeGB < 2', () => {
    const metrics = mockSnapshot({
      diskUsage: { used: 499, total: 500, percent: 99.8, free: 1 }
    });
    const result = evaluateThresholds(metrics, 'CRITICAL');
    expect(result.breached).toBe(true);
  });
});

describe('determineState', () => {
  it('returns CRITICAL when critical conditions met', () => {
    const metrics = mockSnapshot({ cpuLoad: 95, swapUsedGB: 5 });
    expect(determineState(metrics, 'NORMAL')).toBe('CRITICAL');
  });

  it('returns WARNING when only warning conditions met', () => {
    const metrics = mockSnapshot({ cpuLoad: 85 });
    expect(determineState(metrics, 'NORMAL')).toBe('WARNING');
  });

  it('returns CRITICAL when both critical and warning conditions met', () => {
    const metrics = mockSnapshot({ cpuLoad: 95, swapUsedGB: 5 });
    expect(determineState(metrics, 'WARNING')).toBe('CRITICAL');
  });
});
