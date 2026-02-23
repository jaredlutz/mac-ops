import { execa } from 'execa';
import chalk from 'chalk';
import path from 'node:path';
import fs from 'node:fs/promises';
import { resolvePathUnderHome } from '../utils/path-validation.js';

export type SpotlightState = 'on' | 'off';

export interface SpotlightOptions {
  verbose?: boolean;
  force?: boolean;
}

/**
 * Control Spotlight indexing for a specific path
 */
export async function spotlight(
  state: SpotlightState, 
  targetPath: string, 
  options: SpotlightOptions = {}
): Promise<void> {
  const { verbose = false, force = false } = options;
  
  // Validate and resolve path (must be under home)
  if (!targetPath) {
    throw new Error('Path is required for Spotlight control');
  }
  
  const resolvedPath = resolvePathUnderHome(targetPath);
  
  // Check if path exists
  try {
    const stat = await fs.stat(resolvedPath);
    if (!stat.isDirectory()) {
      throw new Error(`Path must be a directory: ${resolvedPath}`);
    }
  } catch (error) {
    if (error instanceof Error && (error as any).code === 'ENOENT') {
      throw new Error(`Directory does not exist: ${resolvedPath}`);
    }
    throw error;
  }
  
  try {
    if (verbose) {
      console.log(chalk.blue(`${state === 'off' ? 'Disabling' : 'Enabling'} Spotlight indexing for: ${resolvedPath}`));
    }
    
    if (state === 'off') {
      // Disable indexing and clear existing index
      await execa('mdutil', ['-i', 'off', resolvedPath], { stdio: 'inherit' });
      
      if (force) {
        try {
          await execa('mdutil', ['-E', resolvedPath], { stdio: 'inherit' });
          if (verbose) {
            console.log(chalk.yellow('Cleared existing Spotlight index'));
          }
        } catch (error) {
          if (verbose) {
            console.warn(chalk.yellow('Could not clear existing index (this is usually fine)'));
          }
        }
      }
    } else {
      // Enable indexing and rebuild index
      await execa('mdutil', ['-i', 'on', resolvedPath], { stdio: 'inherit' });
      
      if (force) {
        try {
          await execa('mdutil', ['-E', resolvedPath], { stdio: 'inherit' });
          if (verbose) {
            console.log(chalk.yellow('Rebuilding Spotlight index'));
          }
        } catch (error) {
          if (verbose) {
            console.warn(chalk.yellow('Could not rebuild index (this is usually fine)'));
          }
        }
      }
    }
    
    if (verbose) {
      console.log(chalk.green(`Spotlight indexing ${state === 'off' ? 'disabled' : 'enabled'} for: ${resolvedPath}`));
    }
  } catch (error) {
    throw new Error(`Failed to control Spotlight: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Get Spotlight status for a path
 */
export async function getSpotlightStatus(targetPath: string): Promise<{
  enabled: boolean;
  indexing: boolean;
  path: string;
}> {
  const resolvedPath = resolvePathUnderHome(targetPath);
  
  try {
    const { stdout } = await execa('mdutil', ['-s', resolvedPath]);
    const enabled = !stdout.includes('disabled');
    const indexing = stdout.includes('Indexing enabled');
    
    return {
      enabled,
      indexing,
      path: resolvedPath
    };
  } catch (error) {
    throw new Error(`Failed to get Spotlight status: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}
