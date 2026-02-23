import { execa } from 'execa';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import chalk from 'chalk';
import { formatBytes } from '../utils/format-bytes.js';

export interface CacheInfo {
  path: string;
  exists: boolean;
  size?: number;
}

export interface CleanCachesOptions {
  yes?: boolean;
  verbose?: boolean;
  dryRun?: boolean;
}

const home = os.homedir();

const TARGETS = [
  // Chrome caches
  path.join(home, 'Library/Application Support/Google/Chrome/Default/Cache'),
  path.join(home, 'Library/Application Support/Google/Chrome/Default/Code Cache'),
  path.join(home, 'Library/Application Support/Google/Chrome/Default/GPUCache'),
  // Cursor caches
  path.join(home, 'Library/Application Support/Cursor/Cache'),
  path.join(home, 'Library/Application Support/Cursor/Code Cache'),
  path.join(home, 'Library/Application Support/Cursor/GPUCache'),
  // Safari caches
  path.join(home, 'Library/Caches/com.apple.Safari'),
  // Firefox caches
  path.join(home, 'Library/Caches/Firefox'),
  path.join(home, 'Library/Application Support/Firefox/Profiles'),
  // Edge caches
  path.join(home, 'Library/Application Support/Microsoft Edge/Default/Cache'),
  path.join(home, 'Library/Application Support/Microsoft Edge/Default/Code Cache'),
  path.join(home, 'Library/Application Support/Microsoft Edge/Default/GPUCache'),
  // System caches
  path.join(home, 'Library/Caches/com.apple.dt.Xcode'),
  // VS Code caches
  path.join(home, 'Library/Application Support/Code/CachedData'),
  path.join(home, 'Library/Application Support/Code/logs'),
];

/**
 * Get information about cache directories
 */
export async function getCacheInfo(options?: { verbose?: boolean }): Promise<CacheInfo[]> {
  const cacheInfo: CacheInfo[] = [];
  const verbose = options?.verbose ?? false;

  for (const cachePath of TARGETS) {
    try {
      const stat = await fs.stat(cachePath);
      if (stat.isDirectory()) {
        // Calculate directory size - use du with better error handling
        let size = 0;
        try {
          const { stdout } = await execa('du', ['-sk', cachePath], { 
            timeout: 10000, // 10 second timeout
            maxBuffer: 1024 * 1024 // 1MB buffer
          });
          const sizeStr = stdout.trim().split(/\s+/)[0];
          const sizeKB = parseInt(sizeStr, 10);
          if (!isNaN(sizeKB) && sizeKB > 0) {
            size = sizeKB * 1024; // Convert KB to bytes
          }
        } catch (error) {
          // If du fails, try a simpler approach or skip size
          // Some directories might be empty or inaccessible
          if (verbose) {
            console.warn(`Could not get size for ${cachePath}: ${error instanceof Error ? error.message : 'Unknown error'}`);
          }
        }
        
        cacheInfo.push({
          path: cachePath,
          exists: true,
          size
        });
      }
    } catch {
      cacheInfo.push({
        path: cachePath,
        exists: false
      });
    }
  }
  
  return cacheInfo;
}

/**
 * Clean cache directories
 */
export async function cleanCaches(options: CleanCachesOptions = {}): Promise<{
  cleaned: string[];
  totalSize: number;
}> {
  const { yes = false, verbose = false, dryRun = false } = options;
  
  const cacheInfo = await getCacheInfo();
  const existingCaches = cacheInfo.filter(c => c.exists);
  
  if (existingCaches.length === 0) {
    if (verbose) {
      console.log(chalk.green('No cache directories found to clean'));
    }
    return { cleaned: [], totalSize: 0 };
  }
  
  // Recalculate sizes right before cleaning (more accurate)
  const cachesWithSizes = await Promise.all(
    existingCaches.map(async (cache) => {
      let size = cache.size || 0;
      if (size === 0) {
        try {
          const { stdout } = await execa('du', ['-sk', cache.path], { timeout: 5000 });
          const sizeStr = stdout.trim().split(/\s+/)[0];
          const sizeKB = parseInt(sizeStr, 10);
          if (!isNaN(sizeKB) && sizeKB > 0) {
            size = sizeKB * 1024;
          }
        } catch {
          // Directory might be empty or inaccessible
        }
      }
      return { ...cache, size };
    })
  );
  
  // Filter out empty caches
  const nonEmptyCaches = cachesWithSizes.filter(c => c.size > 0);
  
  if (nonEmptyCaches.length === 0) {
    if (verbose) {
      console.log(chalk.yellow(`Found ${existingCaches.length} cache directories, but all are empty (already cleaned)`));
    }
    return { cleaned: [], totalSize: 0 };
  }
  
  const totalSize = nonEmptyCaches.reduce((sum, cache) => sum + (cache.size || 0), 0);
  
  if (verbose) {
    console.log(chalk.blue('Cache directories found:'));
    nonEmptyCaches.forEach(cache => {
      const sizeStr = cache.size ? ` (${formatBytes(cache.size)})` : '';
      console.log(`  ${cache.path}${sizeStr}`);
    });
    if (existingCaches.length > nonEmptyCaches.length) {
      console.log(chalk.gray(`  (${existingCaches.length - nonEmptyCaches.length} empty directories skipped)`));
    }
    console.log(chalk.blue(`Total size: ${formatBytes(totalSize)}`));
  }
  
  if (!yes && !dryRun) {
    console.log(chalk.yellow('This will remove the above cache folders.'));
    console.log(chalk.yellow('Re-run with --yes to proceed, or use --dry-run to see what would be cleaned.'));
    return { cleaned: [], totalSize };
  }
  
  if (dryRun) {
    console.log(chalk.blue('Dry run: Would clean the above cache directories'));
    return { cleaned: nonEmptyCaches.map(c => c.path), totalSize };
  }
  
  const cleaned: string[] = [];
  let actualFreed = 0;
  
  for (const cache of nonEmptyCaches) {
    try {
      // Get actual size before deletion (more accurate than pre-calculated)
      let cacheSize = cache.size || 0;
      if (!cacheSize || cacheSize === 0) {
        try {
          const { stdout } = await execa('du', ['-sk', cache.path], { timeout: 5000 });
          const sizeStr = stdout.trim().split(/\s+/)[0];
          const sizeKB = parseInt(sizeStr, 10);
          if (!isNaN(sizeKB) && sizeKB > 0) {
            cacheSize = sizeKB * 1024;
          }
        } catch {
          // If we can't get size, continue anyway
        }
      }
      
      // Remove the directory
      await fs.rm(cache.path, { recursive: true, force: true });
      
      // Recreate empty directory to prevent errors
      await fs.mkdir(cache.path, { recursive: true });
      
      cleaned.push(cache.path);
      actualFreed += cacheSize;
      
      if (verbose) {
        const sizeStr = cacheSize > 0 ? ` (${formatBytes(cacheSize)})` : '';
        console.log(chalk.green(`Cleaned: ${cache.path}${sizeStr}`));
      }
    } catch (error) {
      if (verbose) {
        console.warn(chalk.yellow(`Failed to clean ${cache.path}: ${error instanceof Error ? error.message : 'Unknown error'}`));
      }
    }
  }
  
  // Try to politely ask applications to clear their runtime caches
  if (cleaned.length > 0) {
    try {
      // Chrome restart (best effort)
      await execa('osascript', ['-e', 
        'tell application "Google Chrome" to close (every tab whose URL contains "chrome://restart")'
      ]).catch(() => {});
    } catch {
      // Ignore errors - this is best effort
    }
  }
  
  // Return actual freed size (may differ from pre-calculated if sizes changed)
  return { cleaned, totalSize: actualFreed > 0 ? actualFreed : totalSize };
}
