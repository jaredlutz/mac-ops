import { execa } from 'execa';
import chalk from 'chalk';

export interface KillCursorOptions {
  threshold?: number;
  dryRun?: boolean;
  verbose?: boolean;
}

export interface ProcessInfo {
  pid: string;
  cpu: number;
  command: string;
}

/**
 * Find Cursor Helper (Renderer) processes above CPU threshold
 */
export async function findCursorRenderers(threshold = 180): Promise<ProcessInfo[]> {
  try {
    const { stdout } = await execa('bash', ['-lc', `
      ps -A -o pid=,%cpu=,comm= |
      awk '$3 ~ /Cursor Helper \\(Renderer\\)/ && $2 > ${threshold} {print $1, $2, $3}'
    `]);
    
    const processes: ProcessInfo[] = [];
    const lines = stdout.split('\n').filter(Boolean);
    
    for (const line of lines) {
      const [pid, cpu, command] = line.trim().split(/\s+/, 3);
      if (pid && cpu && command) {
        processes.push({
          pid,
          cpu: parseFloat(cpu),
          command
        });
      }
    }
    
    return processes;
  } catch (error) {
    throw new Error(`Failed to find Cursor processes: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Kill Cursor Helper (Renderer) processes above CPU threshold
 */
export async function killCursorRenderers(options: KillCursorOptions = {}): Promise<ProcessInfo[]> {
  const { threshold = 180, dryRun = false, verbose = false } = options;
  
  const processes = await findCursorRenderers(threshold);
  
  if (processes.length === 0) {
    if (verbose) {
      console.log(chalk.green('No Cursor renderer processes found above threshold'));
    }
    return [];
  }

  if (verbose) {
    console.log(chalk.yellow(`Found ${processes.length} Cursor renderer process(es) above ${threshold}% CPU:`));
    processes.forEach(p => {
      console.log(`  PID ${p.pid}: ${p.cpu}% CPU - ${p.command}`);
    });
  }

  if (dryRun) {
    console.log(chalk.blue('Dry run: Would kill the above processes'));
    return processes;
  }

  const killedProcesses: ProcessInfo[] = [];
  
  for (const process of processes) {
    try {
      await execa('kill', ['-9', process.pid]);
      killedProcesses.push(process);
      if (verbose) {
        console.log(chalk.red(`Killed PID ${process.pid} (${process.cpu}% CPU)`));
      }
    } catch (error) {
      if (verbose) {
        console.warn(chalk.yellow(`Failed to kill PID ${process.pid}: ${error instanceof Error ? error.message : 'Unknown error'}`));
      }
    }
  }

  return killedProcesses;
}
