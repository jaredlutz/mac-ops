import { describe, it, expect } from 'vitest';
import { getHealthStatus } from './metrics.js';
import type { Snapshot } from './metrics.js';

function mockSnapshot(overrides: Partial<Snapshot> = {}): Snapshot {
  return {
    cpuLoad: 50,
    memUsedGB: 8,
    memTotalGB: 16,
    swapUsedGB: 0,
    windowServerCPU: 10,
    ...overrides
  };
}

describe('getHealthStatus', () => {
  it('returns good when all metrics normal', () => {
    const snapshot = mockSnapshot();
    const result = getHealthStatus(snapshot);
    expect(result.level).toBe('good');
    expect(result.issues).toHaveLength(0);
  });

  it('returns warning for elevated CPU', () => {
    const snapshot = mockSnapshot({ cpuLoad: 85 });
    const result = getHealthStatus(snapshot);
    expect(result.level).toBe('warning');
    expect(result.issues.some(i => i.includes('CPU'))).toBe(true);
  });

  it('returns critical for high CPU', () => {
    const snapshot = mockSnapshot({ cpuLoad: 95 });
    const result = getHealthStatus(snapshot);
    expect(result.level).toBe('critical');
    expect(result.issues.some(i => i.includes('High CPU'))).toBe(true);
  });

  it('returns warning for elevated WindowServer CPU', () => {
    const snapshot = mockSnapshot({ windowServerCPU: 35 });
    const result = getHealthStatus(snapshot);
    expect(result.level).toBe('warning');
    expect(result.issues.some(i => i.includes('WindowServer'))).toBe(true);
  });

  it('returns warning for swap usage', () => {
    const snapshot = mockSnapshot({ swapUsedGB: 1.5 });
    const result = getHealthStatus(snapshot);
    expect(result.level).toBe('warning');
    expect(result.issues.some(i => i.includes('swap') || i.includes('Swap'))).toBe(true);
  });

  it('returns critical for high swap', () => {
    const snapshot = mockSnapshot({ swapUsedGB: 3 });
    const result = getHealthStatus(snapshot);
    expect(result.level).toBe('critical');
  });

  it('returns warning for high disk usage', () => {
    const snapshot = mockSnapshot({
      diskUsage: { used: 400, total: 500, percent: 90, free: 50 }
    });
    const result = getHealthStatus(snapshot);
    expect(result.level).toBe('warning');
    expect(result.issues.some(i => i.includes('disk') || i.includes('Disk'))).toBe(true);
  });

  it('returns critical for critical disk space', () => {
    const snapshot = mockSnapshot({
      diskUsage: { used: 498, total: 500, percent: 99.6, free: 1 }
    });
    const result = getHealthStatus(snapshot);
    expect(result.level).toBe('critical');
  });
});
