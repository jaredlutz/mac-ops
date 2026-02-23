#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import inquirer from 'inquirer';
import { snapshot, getHealthStatus } from './metrics.js';
import { killCursorRenderers, findCursorRenderers } from './actions/kill-cursor.js';
import { setVisuals, getVisuals, toggleVisuals } from './actions/reduce-visuals.js';
import { flushDNS, canFlushDNS } from './actions/flush-dns.js';
import { spotlight, getSpotlightStatus } from './actions/spotlight.js';
import { cleanCaches, getCacheInfo } from './actions/clean-caches.js';
import { analyzeDisk, formatAnalysis } from './actions/analyze-disk.js';
import { optimizeDisk } from './actions/optimize-disk.js';
import { getStateMachine } from './core/state-machine.js';
import { enhancedSnapshot } from './metrics.js';
import { determineState } from './core/thresholds.js';
import { getSnapshotStore } from './storage/snapshot-store.js';
import { createSnapshot, rollbackToSnapshot as rollbackSnapshot } from './core/safety.js';
import { formatBytes } from './utils/format-bytes.js';

const program = new Command()
  .name('macops')
  .description('Minimal Mac performance CLI for system health checks and quick fixes')
  .version('0.1.0');

// Global error handler
process.on('uncaughtException', (error) => {
  console.error(chalk.red('Uncaught Exception:'), error.message);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error(chalk.red('Unhandled Rejection:'), reason);
  process.exit(1);
});

/**
 * Display system status with color coding
 */
async function displayStatus(verbose = false) {
  try {
    const s = await snapshot();
    const health = getHealthStatus(s);
    
    // Color coding based on health level
    const cpuColor = s.cpuLoad > 80 ? chalk.red : s.cpuLoad > 60 ? chalk.yellow : chalk.green;
    const wsColor = s.windowServerCPU > 30 ? chalk.red : s.windowServerCPU > 15 ? chalk.yellow : chalk.green;
    const memColor = s.swapUsedGB > 0.5 ? chalk.red : s.swapUsedGB > 0 ? chalk.yellow : chalk.green;
    
    console.log(chalk.cyan.bold('\n📊 System Status\n'));
    
    // CPU and WindowServer
    console.log(`${chalk.bold('CPU:')} ${cpuColor(s.cpuLoad + '%')}  ${chalk.bold('WindowServer:')} ${wsColor(s.windowServerCPU + '%')}`);
    
    // Memory
    const memStr = `${s.memUsedGB}/${s.memTotalGB} GB`;
    const swapStr = s.swapUsedGB > 0 ? ` (swap ${s.swapUsedGB} GB)` : '';
    console.log(`${chalk.bold('Memory:')} ${memColor(memStr + swapStr)}`);
    
    // Disk usage if available - show prominently if critical
    if (s.diskUsage) {
      const diskColor = s.diskUsage.percent > 95 ? chalk.red : s.diskUsage.percent > 85 ? chalk.yellow : chalk.green;
      const diskStr = `${s.diskUsage.used}/${s.diskUsage.total} GB (${s.diskUsage.percent}%)`;
      if (s.diskUsage.percent > 85) {
        console.log(chalk.bold(`\n💾 Disk: ${diskColor(diskStr)}`));
        if (s.diskUsage.percent > 95) {
          console.log(chalk.red.bold('   ⚠️  CRITICAL: Less than 5% disk space remaining!'));
        } else {
          console.log(chalk.yellow.bold('   ⚠️  WARNING: Low disk space'));
        }
      } else {
        console.log(`${chalk.bold('Disk:')} ${diskColor(diskStr)}`);
      }
    }
    
    // Health status
    if (health.level === 'critical') {
      console.log(chalk.red.bold('\n🚨 Critical Issues:'));
      health.issues.forEach(issue => console.log(chalk.red(`  • ${issue}`)));
    } else if (health.level === 'warning') {
      console.log(chalk.yellow.bold('\n⚠️  Warnings:'));
      health.issues.forEach(issue => console.log(chalk.yellow(`  • ${issue}`)));
    } else {
      console.log(chalk.green.bold('\n✅ System is healthy'));
    }
    
    // Recommendations
    if (health.level !== 'good') {
      console.log(chalk.blue.bold('\n💡 Recommendations:'));
      if (s.diskUsage && s.diskUsage.percent > 85) {
        console.log(chalk.blue('  • macops analyze --full (investigate disk usage)'));
        console.log(chalk.blue('  • macops fix disk --yes (optimize disk space)'));
      }
      if (s.cpuLoad > 80 || s.windowServerCPU > 30) {
        console.log(chalk.blue('  • macops fix renderers'));
        console.log(chalk.blue('  • macops fix visuals'));
      }
      if (s.swapUsedGB > 0.5) {
        console.log(chalk.blue('  • macops fix caches --yes'));
      }
      console.log(chalk.blue('  • macops profile coding (for development)'));
    }
    
    if (verbose) {
      console.log(chalk.gray('\nVerbose mode: Use --verbose flag for detailed output'));
    }
    
  } catch (error) {
    console.error(chalk.red('Failed to get system status:'), error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

/**
 * Apply system fixes with confirmation
 */
async function applyFix(what: string, options: any) {
  const { threshold, state, path, yes, verbose, dryRun, includeRisky } = options;
  
  try {
    if (what === 'renderers' || what === 'all') {
      if (verbose) console.log(chalk.blue('Checking for Cursor renderer processes...'));
      
      const processes = await findCursorRenderers(Number(threshold));
      
      if (processes.length === 0) {
        console.log(chalk.green('No Cursor renderer processes found above threshold'));
      } else {
        if (!yes && !dryRun) {
          console.log(chalk.yellow(`Found ${processes.length} Cursor renderer process(es) above ${threshold}% CPU:`));
          processes.forEach(p => {
            console.log(`  PID ${p.pid}: ${p.cpu}% CPU - ${p.command}`);
          });
          
          const { confirm } = await inquirer.prompt([{
            type: 'confirm',
            name: 'confirm',
            message: 'Kill these processes?',
            default: false
          }]);
          
          if (!confirm) {
            console.log(chalk.yellow('Skipped killing processes'));
            return;
          }
        }
        
        const killed = await killCursorRenderers({ threshold: Number(threshold), dryRun, verbose });
        console.log(chalk.green(`Killed ${killed.length} renderer process(es)`));
      }
    }
    
    if (what === 'visuals' || what === 'all') {
      if (verbose) console.log(chalk.blue('Reducing visual effects...'));
      await setVisuals(true, { verbose });
      const v = await getVisuals();
      console.log(chalk.green(`Visual effects reduced (transparency=${v.reduceTransparency}, motion=${v.reduceMotion})`));
    }
    
    if (what === 'dns' || what === 'all') {
      if (verbose) console.log(chalk.blue('Flushing DNS cache...'));
      
      const canFlush = await canFlushDNS();
      if (!canFlush) {
        console.log(chalk.yellow('DNS flush requires admin privileges. You may be prompted for your password.'));
      }
      
      await flushDNS({ verbose });
      console.log(chalk.green('DNS cache flushed'));
    }
    
    if (what === 'spotlight') {
      if (!state || !path) {
        throw new Error('Spotlight control requires --state and --path options');
      }
      
      if (verbose) console.log(chalk.blue(`Setting Spotlight ${state} for ${path}...`));
      await spotlight(state, path, { verbose });
      console.log(chalk.green(`Spotlight ${state} for ${path}`));
    }
    
    if (what === 'caches' || what === 'all') {
      if (verbose) console.log(chalk.blue('Checking cache directories...'));
      
      const cacheInfo = await getCacheInfo();
      const existingCaches = cacheInfo.filter(c => c.exists);
      
      if (existingCaches.length === 0) {
        console.log(chalk.green('No cache directories found to clean'));
      } else {
        if (!yes && !dryRun) {
          console.log(chalk.yellow('Cache directories found:'));
          existingCaches.forEach(cache => {
            const sizeStr = cache.size ? ` (${Math.round(cache.size! / 1024 / 1024)} MB)` : '';
            console.log(`  ${cache.path}${sizeStr}`);
          });
          
          const { confirm } = await inquirer.prompt([{
            type: 'confirm',
            name: 'confirm',
            message: 'Clean these cache directories?',
            default: false
          }]);
          
          if (!confirm) {
            console.log(chalk.yellow('Skipped cleaning caches'));
            return;
          }
        }
        
        const result = await cleanCaches({ yes: true, verbose, dryRun });
        if (dryRun) {
          console.log(chalk.blue(`Would clean ${result.cleaned.length} cache directories`));
        } else {
          console.log(chalk.green(`Cleaned ${result.cleaned.length} cache directories`));
        }
      }
    }
    
    if (what === 'disk' || what === 'all') {
      if (verbose) console.log(chalk.blue('Running disk optimization...'));
      
      const results = await optimizeDisk({ yes, verbose, dryRun, includeRisky });
      
      let totalFreed = 0;
      let successCount = 0;
      
      console.log(chalk.cyan.bold('\n📊 Disk Optimization Results:\n'));
      
      for (const result of results) {
        if (result.success) {
          if (result.sizeFreed > 0 || result.itemsCleaned > 0) {
            const sizeStr = result.sizeFreed > 0 ? ` (${formatBytes(result.sizeFreed)})` : '';
            const itemsStr = result.itemsCleaned > 0 ? ` - ${result.itemsCleaned} item(s)` : '';
            console.log(chalk.green(`✅ ${result.action}${sizeStr}${itemsStr}`));
            totalFreed += result.sizeFreed;
            successCount++;
          } else {
            console.log(chalk.gray(`○ ${result.action} - No items to clean`));
          }
        } else {
          if (result.error && !result.error.includes('not installed') && !result.error.includes('Requires')) {
            console.log(chalk.yellow(`⚠️  ${result.action} - ${result.error}`));
          }
        }
      }
      
      if (totalFreed > 0) {
        console.log(chalk.green.bold(`\n✨ Total space freed: ${formatBytes(totalFreed)}`));
      } else if (successCount === 0 && !dryRun) {
        console.log(chalk.yellow('No disk space was freed. Try running "macops analyze" to investigate.'));
      }
    }
    
  } catch (error) {
    console.error(chalk.red('Fix failed:'), error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

/**
 * Analyze disk usage
 */
async function displayAnalysis(options: any) {
  const { full = false, category, verbose = false } = options;
  
  try {
    if (verbose) {
      console.log(chalk.blue(full ? 'Performing full disk analysis...' : 'Performing quick disk scan...'));
    }
    
    const analysis = await analyzeDisk({ full, category, verbose });
    const formatted = formatAnalysis(analysis, { category });
    console.log(chalk.cyan(formatted));
    
    // Show recommendations based on findings
    if (analysis.categories.length > 0) {
      console.log(chalk.blue.bold('\n💡 Recommendations:'));
      
      const largeCategories = analysis.categories.filter(c => c.percentage > 10);
      for (const cat of largeCategories) {
        if (cat.category === 'Caches') {
          console.log(chalk.blue(`  • macops fix caches --yes (${cat.category} taking ${cat.percentage.toFixed(1)}%)`));
        } else if (cat.category === 'Logs') {
          console.log(chalk.blue(`  • macops fix disk --yes (${cat.category} taking ${cat.percentage.toFixed(1)}%)`));
        } else if (cat.category === 'Developer') {
          console.log(chalk.blue(`  • macops fix disk --yes (${cat.category} taking ${cat.percentage.toFixed(1)}%)`));
        } else if (cat.category === 'Trash') {
          console.log(chalk.blue(`  • macops fix disk --yes (${cat.category} taking ${cat.percentage.toFixed(1)}%)`));
        }
      }
      
      if (analysis.totalSize > 10 * 1024 * 1024 * 1024) { // More than 10GB analyzed
        console.log(chalk.blue('  • macops fix disk --yes (run full disk optimization)'));
      }
    }
    
  } catch (error) {
    console.error(chalk.red('Analysis failed:'), error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

/**
 * Apply preset profiles
 */
async function applyProfile(name: string, options: any) {
  const { verbose } = options;
  
  try {
    if (name === 'coding') {
      if (verbose) console.log(chalk.blue('Applying coding profile...'));
      
      // Reduce visuals
      await setVisuals(true, { verbose });
      
      // Kill high-CPU renderers with lower threshold
      const killed = await killCursorRenderers({ threshold: 150, verbose });
      
      console.log(chalk.green('✅ Coding profile applied'));
      if (killed.length > 0) {
        console.log(chalk.green(`   Killed ${killed.length} high-CPU renderer process(es)`));
      }
      console.log(chalk.green('   Visual effects reduced for better performance'));
      
    } else if (name === 'normal') {
      if (verbose) console.log(chalk.blue('Applying normal profile...'));
      
      // Restore normal visuals
      await setVisuals(false, { verbose });
      
      console.log(chalk.green('✅ Normal profile applied'));
      console.log(chalk.green('   Visual effects restored to normal'));
      
    } else {
      throw new Error(`Unknown profile: ${name}. Available profiles: coding, normal`);
    }
    
  } catch (error) {
    console.error(chalk.red('Profile application failed:'), error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

/**
 * Display current system state
 */
async function displayState(verbose = false) {
  try {
    const stateMachine = getStateMachine();
    const currentState = stateMachine.getCurrentState();
    const stateDuration = stateMachine.getStateDuration();
    const lastTransition = stateMachine.getLastTransition();
    const metrics = await enhancedSnapshot();
    const evaluatedState = determineState(metrics, currentState);

    const stateColor = currentState === 'CRITICAL' ? chalk.red : 
                      currentState === 'WARNING' ? chalk.yellow :
                      currentState === 'RECOVERY' ? chalk.blue : chalk.green;

    console.log(chalk.cyan.bold('\n📊 System State\n'));
    console.log(`${chalk.bold('Current State:')} ${stateColor(currentState)}`);
    console.log(`${chalk.bold('State Duration:')} ${formatDuration(stateDuration)}`);
    
    if (lastTransition) {
      console.log(`${chalk.bold('Last Transition:')} ${lastTransition.from} → ${lastTransition.to}`);
      console.log(`${chalk.bold('Transition Time:')} ${lastTransition.timestamp.toLocaleString()}`);
      if (lastTransition.reason) {
        console.log(`${chalk.bold('Reason:')} ${lastTransition.reason}`);
      }
    }

    if (evaluatedState !== currentState) {
      console.log(chalk.yellow(`\n⚠️  Evaluated state differs: ${evaluatedState}`));
    }

    if (verbose) {
      console.log(chalk.gray('\nVerbose mode: Use --verbose flag for detailed output'));
    }
  } catch (error) {
    console.error(chalk.red('Failed to get system state:'), error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

/**
 * Display state transition history
 */
async function displayStateHistory(limit: number) {
  try {
    const stateMachine = getStateMachine();
    const history = await stateMachine.getStateHistory(limit);

    console.log(chalk.cyan.bold(`\n📜 State History (last ${limit} transitions)\n`));

    if (history.length === 0) {
      console.log(chalk.gray('No state transitions recorded'));
      return;
    }

    for (const transition of history.reverse()) {
      const stateColor = transition.to === 'CRITICAL' ? chalk.red : 
                         transition.to === 'WARNING' ? chalk.yellow :
                         transition.to === 'RECOVERY' ? chalk.blue : chalk.green;
      
      console.log(`${chalk.gray(transition.timestamp.toLocaleString())} ${transition.from} → ${stateColor(transition.to)}`);
      if (transition.reason) {
        console.log(chalk.gray(`  ${transition.reason}`));
      }
      console.log('');
    }
  } catch (error) {
    console.error(chalk.red('Failed to get state history:'), error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

/**
 * List available snapshots
 */
async function listSnapshots(verbose = false) {
  try {
    const snapshotStore = getSnapshotStore();
    const snapshots = await snapshotStore.listSnapshots();

    console.log(chalk.cyan.bold('\n📸 Available Snapshots\n'));

    if (snapshots.length === 0) {
      console.log(chalk.gray('No snapshots available'));
      return;
    }

    for (const snapshot of snapshots) {
      const stateColor = snapshot.state === 'CRITICAL' ? chalk.red : 
                        snapshot.state === 'WARNING' ? chalk.yellow :
                        snapshot.state === 'RECOVERY' ? chalk.blue : chalk.green;
      
      console.log(`${chalk.bold('ID:')} ${snapshot.id}`);
      console.log(`${chalk.bold('State:')} ${stateColor(snapshot.state)}`);
      console.log(`${chalk.bold('Timestamp:')} ${snapshot.timestamp.toLocaleString()}`);
      console.log(`${chalk.bold('Actions:')} ${snapshot.actions.length}`);
      
      if (verbose) {
        console.log(chalk.gray(`  CPU: ${snapshot.metrics.cpuLoad}%`));
        console.log(chalk.gray(`  Memory: ${snapshot.metrics.memUsedGB}/${snapshot.metrics.memTotalGB} GB`));
        if (snapshot.metrics.diskUsage) {
          console.log(chalk.gray(`  Disk: ${snapshot.metrics.diskUsage.percent}%`));
        }
      }
      console.log('');
    }
  } catch (error) {
    console.error(chalk.red('Failed to list snapshots:'), error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

/**
 * Rollback to a snapshot
 */
async function rollbackToSnapshot(snapshotId: string, yes: boolean) {
  try {
    const snapshotStore = getSnapshotStore();
    const snapshot = await snapshotStore.loadSnapshot(snapshotId);

    if (!snapshot) {
      console.error(chalk.red(`Snapshot ${snapshotId} not found`));
      process.exit(1);
    }

    console.log(chalk.yellow(`\n⚠️  Rollback Warning\n`));
    console.log(`This will rollback to snapshot: ${snapshotId}`);
    console.log(`State: ${snapshot.state}`);
    console.log(`Timestamp: ${snapshot.timestamp.toLocaleString()}`);
    console.log(`Actions recorded: ${snapshot.actions.length}`);

    if (!yes) {
      const { confirm } = await inquirer.prompt([{
        type: 'confirm',
        name: 'confirm',
        message: 'Are you sure you want to rollback?',
        default: false
      }]);

      if (!confirm) {
        console.log(chalk.yellow('Rollback cancelled'));
        return;
      }
    }

    await rollbackSnapshot(snapshotId);
    console.log(chalk.green(`\n✅ Rolled back to snapshot ${snapshotId}`));
  } catch (error) {
    console.error(chalk.red('Rollback failed:'), error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

/**
 * Format duration in milliseconds to human readable string
 */
function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${Math.round(ms / 1000)}s`;
  if (ms < 3600000) return `${Math.round(ms / 60000)}m`;
  return `${Math.round(ms / 3600000)}h`;
}

// Status command
program
  .command('status')
  .description('Show system health snapshot')
  .option('-v, --verbose', 'verbose output')
  .action(async (options) => {
    await displayStatus(options.verbose);
  });

// Fix command
program
  .command('fix')
  .argument('<what>', 'renderers|visuals|dns|spotlight|caches|disk|all')
  .option('-t, --threshold <n>', 'CPU % threshold for renderers', '180')
  .option('-s, --state <on|off>', 'spotlight state (required for spotlight)')
  .option('-p, --path <path>', 'path for spotlight control (required for spotlight)')
  .option('-y, --yes', 'skip confirmation prompts')
  .option('-v, --verbose', 'verbose output')
  .option('--dry-run', 'show what would be done without doing it')
  .option('--include-risky', 'include risky optimizations (e.g., Docker cleanup)')
  .description('Apply targeted system fixes')
  .action(async (what, options) => {
    await applyFix(what, options);
  });

// Analyze command
program
  .command('analyze')
  .description('Analyze disk space usage')
  .option('--full', 'perform full scan (slower but more comprehensive)')
  .option('-c, --category <category>', 'filter by category')
  .option('-v, --verbose', 'verbose output')
  .action(async (options) => {
    await displayAnalysis(options);
  });

// Profile command
program
  .command('profile')
  .argument('<name>', 'coding|normal')
  .option('-v, --verbose', 'verbose output')
  .description('Apply preset system configurations')
  .action(async (name, options) => {
    await applyProfile(name, options);
  });

// State command
program
  .command('state')
  .description('Show current system state')
  .option('-v, --verbose', 'verbose output')
  .action(async (options) => {
    await displayState(options.verbose);
  });

// State history command
program
  .command('state:history')
  .description('Show state transition history')
  .option('-l, --limit <n>', 'limit number of transitions', '50')
  .action(async (options) => {
    await displayStateHistory(parseInt(options.limit, 10));
  });

// Snapshot command
program
  .command('snapshot')
  .description('List available snapshots')
  .option('-v, --verbose', 'verbose output')
  .action(async (options) => {
    await listSnapshots(options.verbose);
  });

// Rollback command
program
  .command('rollback')
  .argument('<snapshotId>', 'snapshot ID to rollback to')
  .option('-y, --yes', 'skip confirmation')
  .description('Rollback to a previous snapshot')
  .action(async (snapshotId, options) => {
    await rollbackToSnapshot(snapshotId, options.yes);
  });

// Parse command line arguments
program.parse();
