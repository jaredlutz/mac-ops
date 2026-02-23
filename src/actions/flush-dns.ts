import { execa } from 'execa';
import chalk from 'chalk';

export interface FlushDNSOptions {
  verbose?: boolean;
}

/**
 * Flush DNS cache
 */
export async function flushDNS(options: FlushDNSOptions = {}): Promise<void> {
  const { verbose = false } = options;
  
  try {
    if (verbose) {
      console.log(chalk.blue('Flushing DNS cache...'));
    }
    
    // Flush DNS cache and restart mDNSResponder
    await execa('bash', ['-lc', 
      'sudo dscacheutil -flushcache && sudo killall -HUP mDNSResponder'
    ], { 
      stdio: 'inherit' 
    });
    
    if (verbose) {
      console.log(chalk.green('DNS cache flushed successfully'));
    }
  } catch (error) {
    // Check if it's a permission error
    if (error instanceof Error && error.message.includes('sudo')) {
      throw new Error('DNS flush requires admin privileges. Please run with sudo or enter your password when prompted.');
    }
    throw new Error(`Failed to flush DNS cache: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Check if DNS flush is available (requires admin privileges)
 */
export async function canFlushDNS(): Promise<boolean> {
  try {
    // Try to check if we can run sudo commands
    await execa('sudo', ['-n', 'true'], { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}
