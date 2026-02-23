import path from 'node:path';
import os from 'node:os';

/**
 * Resolve path and ensure it is within the user's home directory.
 * Throws if the resolved path is outside home (e.g. path traversal).
 */
export function resolvePathUnderHome(targetPath: string): string {
  const home = path.resolve(os.homedir());
  const resolved = path.resolve(targetPath);
  const homeWithSep = home + path.sep;
  if (resolved !== home && !resolved.startsWith(homeWithSep)) {
    throw new Error(`Path must be within your home directory (${home})`);
  }
  return resolved;
}
