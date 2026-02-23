import { execa } from 'execa';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import chalk from 'chalk';
import { formatBytes } from '../utils/format-bytes.js';

export interface OptimizationResult {
  action: string;
  success: boolean;
  sizeFreed: number;
  itemsCleaned: number;
  error?: string;
}

export interface OptimizeDiskOptions {
  yes?: boolean;
  verbose?: boolean;
  dryRun?: boolean;
  includeRisky?: boolean;
}

const home = os.homedir();

/**
 * Get directory size
 */
async function getDirSize(dirPath: string): Promise<number> {
  try {
    const { stdout } = await execa('du', ['-sk', dirPath]);
    const sizeKB = parseInt(stdout.split('\t')[0]);
    return sizeKB * 1024;
  } catch {
    return 0;
  }
}

/**
 * Clean system logs older than specified days
 */
export async function cleanSystemLogs(options: OptimizeDiskOptions = {}): Promise<OptimizationResult> {
  const { yes = false, verbose = false, dryRun = false } = options;
  const logDirs = [
    path.join(home, 'Library/Logs'),
    '/var/log'
  ];
  
  let totalSize = 0;
  let itemsCleaned = 0;
  
  for (const logDir of logDirs) {
    try {
      await fs.access(logDir);
      const sizeBefore = await getDirSize(logDir);
      
      if (dryRun) {
        totalSize += sizeBefore;
        itemsCleaned++;
        if (verbose) {
          console.log(chalk.blue(`Would clean logs in: ${logDir}`));
        }
        continue;
      }
      
      if (!yes) {
        if (verbose) {
          console.log(chalk.yellow(`Found logs: ${logDir} (${formatBytes(sizeBefore)})`));
        }
        continue;
      }
      
      // Find and remove log files older than 30 days
      try {
        await execa('find', [
          logDir,
          '-type', 'f',
          '-name', '*.log',
          '-mtime', '+30',
          '-delete'
        ]);
        
        const sizeAfter = await getDirSize(logDir);
        const freed = sizeBefore - sizeAfter;
        totalSize += freed;
        itemsCleaned++;
        
        if (verbose) {
          console.log(chalk.green(`Cleaned logs in: ${logDir} (freed ${formatBytes(freed)})`));
        }
      } catch {
        // Some logs may require sudo, skip silently
      }
    } catch {
      // Directory doesn't exist or not accessible
    }
  }
  
  return {
    action: 'System Logs',
    success: true,
    sizeFreed: totalSize,
    itemsCleaned
  };
}

/**
 * Clean Xcode derived data
 */
export async function cleanXcodeDerivedData(options: OptimizeDiskOptions = {}): Promise<OptimizationResult> {
  const { yes = false, verbose = false, dryRun = false } = options;
  const derivedDataPath = path.join(home, 'Library/Developer/Xcode/DerivedData');
  
  try {
    await fs.access(derivedDataPath);
    const sizeBefore = await getDirSize(derivedDataPath);
    
    if (sizeBefore === 0) {
      return {
        action: 'Xcode Derived Data',
        success: true,
        sizeFreed: 0,
        itemsCleaned: 0
      };
    }
    
    if (dryRun) {
      if (verbose) {
        console.log(chalk.blue(`Would clean Xcode Derived Data: ${formatBytes(sizeBefore)}`));
      }
      return {
        action: 'Xcode Derived Data',
        success: true,
        sizeFreed: sizeBefore,
        itemsCleaned: 1
      };
    }
    
    if (!yes) {
      if (verbose) {
        console.log(chalk.yellow(`Found Xcode Derived Data: ${formatBytes(sizeBefore)}`));
      }
      return {
        action: 'Xcode Derived Data',
        success: true,
        sizeFreed: 0,
        itemsCleaned: 0
      };
    }
    
    await fs.rm(derivedDataPath, { recursive: true, force: true });
    await fs.mkdir(derivedDataPath, { recursive: true });
    
    if (verbose) {
      console.log(chalk.green(`Cleaned Xcode Derived Data: ${formatBytes(sizeBefore)}`));
    }
    
    return {
      action: 'Xcode Derived Data',
      success: true,
      sizeFreed: sizeBefore,
      itemsCleaned: 1
    };
  } catch (error) {
    return {
      action: 'Xcode Derived Data',
      success: false,
      sizeFreed: 0,
      itemsCleaned: 0,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Clean npm cache
 */
export async function cleanNpmCache(options: OptimizeDiskOptions = {}): Promise<OptimizationResult> {
  const { yes = false, verbose = false, dryRun = false } = options;
  const npmCachePath = path.join(home, '.npm');
  
  try {
    await fs.access(npmCachePath);
    const sizeBefore = await getDirSize(npmCachePath);
    
    if (sizeBefore === 0) {
      return {
        action: 'npm Cache',
        success: true,
        sizeFreed: 0,
        itemsCleaned: 0
      };
    }
    
    if (dryRun) {
      if (verbose) {
        console.log(chalk.blue(`Would clean npm cache: ${formatBytes(sizeBefore)}`));
      }
      return {
        action: 'npm Cache',
        success: true,
        sizeFreed: sizeBefore,
        itemsCleaned: 1
      };
    }
    
    if (!yes) {
      if (verbose) {
        console.log(chalk.yellow(`Found npm cache: ${formatBytes(sizeBefore)}`));
      }
      return {
        action: 'npm Cache',
        success: true,
        sizeFreed: 0,
        itemsCleaned: 0
      };
    }
    
    await fs.rm(npmCachePath, { recursive: true, force: true });
    await fs.mkdir(npmCachePath, { recursive: true });
    
    if (verbose) {
      console.log(chalk.green(`Cleaned npm cache: ${formatBytes(sizeBefore)}`));
    }
    
    return {
      action: 'npm Cache',
      success: true,
      sizeFreed: sizeBefore,
      itemsCleaned: 1
    };
  } catch (error) {
    return {
      action: 'npm Cache',
      success: false,
      sizeFreed: 0,
      itemsCleaned: 0,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Clean Homebrew cache
 */
export async function cleanHomebrewCache(options: OptimizeDiskOptions = {}): Promise<OptimizationResult> {
  const { yes = false, verbose = false, dryRun = false } = options;
  
  try {
    // Check if brew is installed
    await execa('which', ['brew']);
    
    // Get brew cache path
    const { stdout: cachePath } = await execa('brew', ['--cache']);
    const sizeBefore = await getDirSize(cachePath.trim());
    
    if (sizeBefore === 0) {
      return {
        action: 'Homebrew Cache',
        success: true,
        sizeFreed: 0,
        itemsCleaned: 0
      };
    }
    
    if (dryRun) {
      if (verbose) {
        console.log(chalk.blue(`Would clean Homebrew cache: ${formatBytes(sizeBefore)}`));
      }
      return {
        action: 'Homebrew Cache',
        success: true,
        sizeFreed: sizeBefore,
        itemsCleaned: 1
      };
    }
    
    if (!yes) {
      if (verbose) {
        console.log(chalk.yellow(`Found Homebrew cache: ${formatBytes(sizeBefore)}`));
      }
      return {
        action: 'Homebrew Cache',
        success: true,
        sizeFreed: 0,
        itemsCleaned: 0
      };
    }
    
    await execa('brew', ['cleanup', '--prune=all']);
    
    if (verbose) {
      console.log(chalk.green(`Cleaned Homebrew cache: ${formatBytes(sizeBefore)}`));
    }
    
    return {
      action: 'Homebrew Cache',
      success: true,
      sizeFreed: sizeBefore,
      itemsCleaned: 1
    };
  } catch (error) {
    // Homebrew not installed or error
    return {
      action: 'Homebrew Cache',
      success: false,
      sizeFreed: 0,
      itemsCleaned: 0,
      error: error instanceof Error ? error.message : 'Homebrew not installed'
    };
  }
}

/**
 * Clean Docker (requires confirmation)
 */
export async function cleanDocker(options: OptimizeDiskOptions = {}): Promise<OptimizationResult> {
  const { yes = false, verbose = false, dryRun = false, includeRisky = false } = options;
  
  if (!includeRisky) {
    return {
      action: 'Docker',
      success: false,
      sizeFreed: 0,
      itemsCleaned: 0,
      error: 'Docker cleanup requires --include-risky flag'
    };
  }
  
  try {
    await execa('which', ['docker']);
    
    if (dryRun) {
      if (verbose) {
        console.log(chalk.blue('Would clean Docker images and containers'));
      }
      return {
        action: 'Docker',
        success: true,
        sizeFreed: 0, // Can't determine size without actually cleaning
        itemsCleaned: 0
      };
    }
    
    if (!yes) {
      if (verbose) {
        console.log(chalk.yellow('Docker cleanup requires --yes flag'));
      }
      return {
        action: 'Docker',
        success: false,
        sizeFreed: 0,
        itemsCleaned: 0,
        error: 'Requires confirmation'
      };
    }
    
    // Prune system
    await execa('docker', ['system', 'prune', '-a', '-f', '--volumes']);
    
    if (verbose) {
      console.log(chalk.green('Cleaned Docker system'));
    }
    
    return {
      action: 'Docker',
      success: true,
      sizeFreed: 0, // Docker doesn't provide size info easily
      itemsCleaned: 1
    };
  } catch (error) {
    return {
      action: 'Docker',
      success: false,
      sizeFreed: 0,
      itemsCleaned: 0,
      error: error instanceof Error ? error.message : 'Docker not installed'
    };
  }
}

/**
 * Clean Time Machine local snapshots
 */
export async function cleanTimeMachineSnapshots(options: OptimizeDiskOptions = {}): Promise<OptimizationResult> {
  const { yes = false, verbose = false, dryRun = false } = options;
  
  try {
    const { stdout: listOutput } = await execa('tmutil', ['listlocalsnapshots', '/']).catch(() => ({ stdout: '' }));
    
    if (!listOutput.trim()) {
      return {
        action: 'Time Machine Snapshots',
        success: true,
        sizeFreed: 0,
        itemsCleaned: 0
      };
    }
    
    const snapshots = listOutput.split('\n').filter(line => line.includes('com.apple.TimeMachine'));
    
    if (snapshots.length === 0) {
      return {
        action: 'Time Machine Snapshots',
        success: true,
        sizeFreed: 0,
        itemsCleaned: 0
      };
    }
    
    if (dryRun) {
      if (verbose) {
        console.log(chalk.blue(`Would clean ${snapshots.length} Time Machine snapshots`));
      }
      return {
        action: 'Time Machine Snapshots',
        success: true,
        sizeFreed: 0, // Can't determine size easily
        itemsCleaned: snapshots.length
      };
    }
    
    if (!yes) {
      if (verbose) {
        console.log(chalk.yellow(`Found ${snapshots.length} Time Machine snapshots`));
      }
      return {
        action: 'Time Machine Snapshots',
        success: true,
        sizeFreed: 0,
        itemsCleaned: 0
      };
    }
    
    // Delete local snapshots
    for (const snapshot of snapshots) {
      const snapshotId = snapshot.match(/com\.apple\.TimeMachine\.([\d-]+)/)?.[1];
      if (snapshotId) {
        await execa('tmutil', ['deletelocalsnapshots', snapshotId]).catch(() => {});
      }
    }
    
    if (verbose) {
      console.log(chalk.green(`Cleaned ${snapshots.length} Time Machine snapshots`));
    }
    
    return {
      action: 'Time Machine Snapshots',
      success: true,
      sizeFreed: 0,
      itemsCleaned: snapshots.length
    };
  } catch (error) {
    return {
      action: 'Time Machine Snapshots',
      success: false,
      sizeFreed: 0,
      itemsCleaned: 0,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Empty trash
 */
export async function emptyTrash(options: OptimizeDiskOptions = {}): Promise<OptimizationResult> {
  const { yes = false, verbose = false, dryRun = false } = options;
  const trashPath = path.join(home, '.Trash');
  
  try {
    await fs.access(trashPath);
    const sizeBefore = await getDirSize(trashPath);
    
    if (sizeBefore === 0) {
      return {
        action: 'Trash',
        success: true,
        sizeFreed: 0,
        itemsCleaned: 0
      };
    }
    
    if (dryRun) {
      if (verbose) {
        console.log(chalk.blue(`Would empty trash: ${formatBytes(sizeBefore)}`));
      }
      return {
        action: 'Trash',
        success: true,
        sizeFreed: sizeBefore,
        itemsCleaned: 1
      };
    }
    
    if (!yes) {
      if (verbose) {
        console.log(chalk.yellow(`Found trash: ${formatBytes(sizeBefore)}`));
      }
      return {
        action: 'Trash',
        success: true,
        sizeFreed: 0,
        itemsCleaned: 0
      };
    }
    
    await execa('rm', ['-rf', path.join(trashPath, '*')]);
    
    if (verbose) {
      console.log(chalk.green(`Emptied trash: ${formatBytes(sizeBefore)}`));
    }
    
    return {
      action: 'Trash',
      success: true,
      sizeFreed: sizeBefore,
      itemsCleaned: 1
    };
  } catch (error) {
    return {
      action: 'Trash',
      success: false,
      sizeFreed: 0,
      itemsCleaned: 0,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Clean old iOS backups
 */
export async function cleanIOSBackups(options: OptimizeDiskOptions = {}): Promise<OptimizationResult> {
  const { yes = false, verbose = false, dryRun = false } = options;
  const backupPath = path.join(home, 'Library/Application Support/MobileSync/Backup');
  
  try {
    await fs.access(backupPath);
    const entries = await fs.readdir(backupPath);
    
    if (entries.length === 0) {
      return {
        action: 'iOS Backups',
        success: true,
        sizeFreed: 0,
        itemsCleaned: 0
      };
    }
    
    let totalSize = 0;
    for (const entry of entries) {
      const entryPath = path.join(backupPath, entry);
      totalSize += await getDirSize(entryPath);
    }
    
    if (dryRun) {
      if (verbose) {
        console.log(chalk.blue(`Would clean ${entries.length} iOS backups: ${formatBytes(totalSize)}`));
      }
      return {
        action: 'iOS Backups',
        success: true,
        sizeFreed: totalSize,
        itemsCleaned: entries.length
      };
    }
    
    if (!yes) {
      if (verbose) {
        console.log(chalk.yellow(`Found ${entries.length} iOS backups: ${formatBytes(totalSize)}`));
      }
      return {
        action: 'iOS Backups',
        success: true,
        sizeFreed: 0,
        itemsCleaned: 0
      };
    }
    
    // Keep only the most recent backup, delete older ones
    const backupDirs = await Promise.all(
      entries.map(async (entry) => {
        const entryPath = path.join(backupPath, entry);
        const stat = await fs.stat(entryPath);
        return { path: entryPath, mtime: stat.mtime };
      })
    );
    
    backupDirs.sort((a, b) => b.mtime.getTime() - a.mtime.getTime());
    
    // Delete all but the most recent
    let cleaned = 0;
    for (const backup of backupDirs.slice(1)) {
      await fs.rm(backup.path, { recursive: true, force: true });
      cleaned++;
    }
    
    if (verbose) {
      console.log(chalk.green(`Cleaned ${cleaned} old iOS backups`));
    }
    
    return {
      action: 'iOS Backups',
      success: true,
      sizeFreed: totalSize * 0.8, // Estimate, keeping most recent
      itemsCleaned: cleaned
    };
  } catch (error) {
    return {
      action: 'iOS Backups',
      success: false,
      sizeFreed: 0,
      itemsCleaned: 0,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Run all disk optimizations
 */
export async function optimizeDisk(options: OptimizeDiskOptions = {}): Promise<OptimizationResult[]> {
  const results: OptimizationResult[] = [];
  
  // Safe optimizations
  results.push(await cleanSystemLogs(options));
  results.push(await cleanXcodeDerivedData(options));
  results.push(await cleanNpmCache(options));
  results.push(await cleanHomebrewCache(options));
  results.push(await cleanTimeMachineSnapshots(options));
  results.push(await emptyTrash(options));
  results.push(await cleanIOSBackups(options));
  
  // Risky optimizations (require flag)
  if (options.includeRisky) {
    results.push(await cleanDocker(options));
  }
  
  return results;
}

