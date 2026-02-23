import { execa } from 'execa';
import chalk from 'chalk';

export interface VisualSettings {
  reduceTransparency: boolean;
  reduceMotion: boolean;
}

export interface VisualOptions {
  verbose?: boolean;
}

/**
 * Set visual accessibility settings
 * Note: These settings may require user interaction or admin privileges on some macOS versions
 */
export async function setVisuals(reduce: boolean, options: VisualOptions = {}): Promise<void> {
  const { verbose = false } = options;
  const val = reduce ? '1' : '0';
  
  // First, check current values to avoid unnecessary writes
  let currentTransparency: string | null = null;
  let currentMotion: string | null = null;
  
  try {
    const rt = await execa('bash', ['-lc', `defaults read com.apple.universalaccess reduceTransparency 2>/dev/null || echo ""`]);
    currentTransparency = rt.stdout.trim();
  } catch {
    // Setting doesn't exist or can't be read
  }
  
  try {
    const rm = await execa('bash', ['-lc', `defaults read com.apple.universalaccess reduceMotion 2>/dev/null || echo ""`]);
    currentMotion = rm.stdout.trim();
  } catch {
    // Setting doesn't exist or can't be read
  }
  
  // Check if settings are already at desired values
  const transparencyAlreadySet = currentTransparency === val;
  const motionAlreadySet = currentMotion === val;
  
  if (transparencyAlreadySet && motionAlreadySet) {
    if (verbose) {
      const status = reduce ? 'already enabled' : 'already disabled';
      console.log(chalk.green(`Visual effects ${status} (no changes needed)`));
    }
    return; // Already set correctly, no need to write
  }
  
  const results: { success: boolean; setting: string; error?: string; skipped?: boolean }[] = [];
  
  // Try to set reduceTransparency (only if it needs to change)
  if (transparencyAlreadySet) {
    results.push({ success: true, setting: 'reduceTransparency', skipped: true });
  } else {
    try {
      await execa('defaults', ['write', 'com.apple.universalaccess', 'reduceTransparency', '-int', val]);
      results.push({ success: true, setting: 'reduceTransparency' });
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      results.push({ success: false, setting: 'reduceTransparency', error: errorMsg });
    }
  }
  
  // Try to set reduceMotion (only if it needs to change)
  if (motionAlreadySet) {
    results.push({ success: true, setting: 'reduceMotion', skipped: true });
  } else {
    try {
      await execa('defaults', ['write', 'com.apple.universalaccess', 'reduceMotion', '-int', val]);
      results.push({ success: true, setting: 'reduceMotion' });
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      results.push({ success: false, setting: 'reduceMotion', error: errorMsg });
    }
  }
  
  // Check results
  const succeeded = results.filter(r => r.success);
  const failed = results.filter(r => !r.success);
  const skipped = results.filter(r => r.skipped);
  
  if (failed.length > 0 && succeeded.length === skipped.length) {
    // All non-skipped operations failed - provide helpful error message
    const errorDetails = failed.map(f => `${f.setting}: ${f.error}`).join('; ');
    throw new Error(
      `Failed to set visual settings. This may require:\n` +
      `1. User interaction (macOS may require you to approve the change)\n` +
      `2. Admin privileges\n` +
      `3. Manual change via System Settings > Accessibility > Display\n\n` +
      `Errors: ${errorDetails}\n\n` +
      `Note: Settings that are already correct will be skipped.\n` +
      `You can manually change these settings:\n` +
      `- Open System Settings > Accessibility > Display\n` +
      `- Enable/disable "Reduce motion" and "Reduce transparency" as needed`
    );
  } else if (failed.length > 0) {
    // Some succeeded, some failed - warn but don't fail
    if (verbose) {
      console.log(chalk.yellow(`Warning: Some visual settings could not be changed:`));
      failed.forEach(f => {
        console.log(chalk.yellow(`  - ${f.setting}: ${f.error}`));
      });
      const changed = succeeded.filter(s => !s.skipped).map(s => s.setting);
      if (changed.length > 0) {
        console.log(chalk.green(`Successfully changed: ${changed.join(', ')}`));
      }
      if (skipped.length > 0) {
        console.log(chalk.blue(`Already set correctly: ${skipped.map(s => s.setting).join(', ')}`));
      }
    }
  } else {
    // All succeeded (including skipped)
    if (verbose) {
      const changed = succeeded.filter(s => !s.skipped);
      const action = reduce ? 'enabled' : 'disabled';
      if (changed.length > 0) {
        console.log(chalk.green(`Visual effects ${action}: ${changed.map(s => s.setting).join(', ')}`));
      }
      if (skipped.length > 0) {
        console.log(chalk.blue(`Settings already correct: ${skipped.map(s => s.setting).join(', ')}`));
      }
    }
  }
}

/**
 * Get current visual accessibility settings
 */
export async function getVisuals(): Promise<VisualSettings> {
  try {
    const [rt, rm] = await Promise.all([
      execa('bash', ['-lc', `defaults read com.apple.universalaccess reduceTransparency 2>/dev/null || echo 0`]),
      execa('bash', ['-lc', `defaults read com.apple.universalaccess reduceMotion 2>/dev/null || echo 0`]),
    ]);
    
    return {
      reduceTransparency: rt.stdout.trim() === '1',
      reduceMotion: rm.stdout.trim() === '1'
    };
  } catch (error) {
    throw new Error(`Failed to get visual settings: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Toggle visual settings with confirmation
 */
export async function toggleVisuals(options: VisualOptions = {}): Promise<VisualSettings> {
  const { verbose = false } = options;
  
  const current = await getVisuals();
  const newReduce = !current.reduceTransparency; // Toggle based on transparency setting
  
  await setVisuals(newReduce, options);
  
  if (verbose) {
    const status = newReduce ? 'reduced' : 'normal';
    console.log(chalk.green(`Visual effects set to ${status}`));
  }
  
  return await getVisuals();
}
