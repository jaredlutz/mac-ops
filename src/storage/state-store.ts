import { promises as fs } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import type { PersistedState } from '../core/types.js';
import type { SystemState } from '../core/state-machine.js';

const STATE_DIR = process.env.STATE_DIR || join(homedir(), '.mac-ops', 'state');
const STATE_FILE = join(STATE_DIR, 'current-state.json');

let stateStoreInstance: StateStore | null = null;

export class StateStore {
  private stateDir: string;

  constructor(stateDir: string = STATE_DIR) {
    this.stateDir = stateDir;
  }

  async ensureDir(): Promise<void> {
    try {
      await fs.mkdir(this.stateDir, { recursive: true });
    } catch (error) {
      // Directory might already exist
    }
  }

  async saveState(state: PersistedState): Promise<void> {
    await this.ensureDir();
    await fs.writeFile(
      STATE_FILE,
      JSON.stringify({
        ...state,
        stateStartTime: state.stateStartTime.toISOString(),
        lastTransition: state.lastTransition ? {
          ...state.lastTransition,
          timestamp: state.lastTransition.timestamp.toISOString(),
          metrics: state.lastTransition.metrics
        } : null
      }, null, 2),
      'utf-8'
    );
  }

  async loadState(): Promise<PersistedState | null> {
    try {
      const data = JSON.parse(await fs.readFile(STATE_FILE, 'utf-8'));
      return {
        state: data.state as SystemState,
        stateStartTime: new Date(data.stateStartTime),
        lastTransition: data.lastTransition ? {
          ...data.lastTransition,
          timestamp: new Date(data.lastTransition.timestamp)
        } : null
      };
    } catch (error) {
      // File doesn't exist or is invalid
      return null;
    }
  }

  async clearState(): Promise<void> {
    try {
      await fs.unlink(STATE_FILE);
    } catch (error) {
      // File doesn't exist, ignore
    }
  }
}

export function getStateStore(): StateStore {
  if (!stateStoreInstance) {
    stateStoreInstance = new StateStore();
  }
  return stateStoreInstance;
}

