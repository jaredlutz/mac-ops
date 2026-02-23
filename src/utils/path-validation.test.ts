import { describe, it, expect } from 'vitest';
import { resolvePathUnderHome } from './path-validation.js';
import path from 'node:path';
import os from 'node:os';

describe('resolvePathUnderHome', () => {
  const home = path.resolve(os.homedir());

  it('accepts path inside home', () => {
    const subPath = path.join(home, 'code', 'project');
    const result = resolvePathUnderHome(subPath);
    expect(result).toBe(path.resolve(subPath));
  });

  it('accepts home directory itself', () => {
    const result = resolvePathUnderHome(home);
    expect(result).toBe(home);
  });

  it('rejects path outside home', () => {
    expect(() => resolvePathUnderHome('/etc')).toThrow('Path must be within your home directory');
    expect(() => resolvePathUnderHome('/')).toThrow('Path must be within your home directory');
  });

  it('rejects path traversal outside home', () => {
    expect(() => resolvePathUnderHome(path.join(home, '..', 'etc'))).toThrow('Path must be within your home directory');
  });
});
