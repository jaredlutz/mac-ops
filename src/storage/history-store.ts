import { promises as fs } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import type { StateTransition } from '../core/types.js';

const STATE_DIR = process.env.STATE_DIR || join(homedir(), '.mac-ops', 'state');
const HISTORY_FILE = join(STATE_DIR, 'state-history.json');

let historyStoreInstance: HistoryStore | null = null;

export class HistoryStore {
  private historyFile: string;
  private maxHistorySize: number;

  constructor(historyFile: string = HISTORY_FILE, maxHistorySize: number = 1000) {
    this.historyFile = historyFile;
    this.maxHistorySize = maxHistorySize;
  }

  async ensureDir(): Promise<void> {
    try {
      await fs.mkdir(STATE_DIR, { recursive: true });
    } catch (error) {
      // Directory might already exist
    }
  }

  async addTransition(transition: StateTransition): Promise<void> {
    await this.ensureDir();
    const history = await this.getHistory();
    // Convert to serializable format
    const serializedTransition = {
      ...transition,
      timestamp: transition.timestamp.toISOString(),
      metrics: transition.metrics as any
    };
    history.push(serializedTransition as any);

    // Keep only last maxHistorySize entries
    if (history.length > this.maxHistorySize) {
      history.shift();
    }

    await fs.writeFile(
      this.historyFile,
      JSON.stringify(history, null, 2),
      'utf-8'
    );
  }

  async getHistory(limit?: number): Promise<StateTransition[]> {
    try {
      const data = JSON.parse(await fs.readFile(this.historyFile, 'utf-8'));
      const history = Array.isArray(data) ? data : [];
      const transitions = history.map((t: any) => ({
        ...t,
        timestamp: new Date(t.timestamp)
      }));

      if (limit) {
        return transitions.slice(-limit);
      }
      return transitions;
    } catch (error) {
      return [];
    }
  }

  async clearHistory(): Promise<void> {
    try {
      await fs.unlink(this.historyFile);
    } catch (error) {
      // File doesn't exist, ignore
    }
  }
}

export function getHistoryStore(): HistoryStore {
  if (!historyStoreInstance) {
    historyStoreInstance = new HistoryStore();
  }
  return historyStoreInstance;
}

