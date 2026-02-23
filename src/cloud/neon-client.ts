// Optional import - only used if Neon is configured
let neon: any;
try {
  neon = require('@neondatabase/serverless').neon;
} catch {
  // Neon not installed, will fail gracefully
}
import type { MetadataRecord } from './types.js';
import type { StateTransition } from '../core/types.js';

export interface NeonConfig {
  connectionString: string;
}

export class NeonClient {
  private sql: ReturnType<typeof neon>;

  constructor(config: NeonConfig) {
    if (!neon) {
      throw new Error('@neondatabase/serverless is not installed. Install it to use Neon Postgres.');
    }
    this.sql = neon(config.connectionString);
  }

  async saveMetadata(metadata: MetadataRecord): Promise<void> {
    try {
      await this.sql`
        INSERT INTO state_metadata (device_id, timestamp, state, cpu, memory, disk_free, swap)
        VALUES (${metadata.deviceId}, ${metadata.timestamp.toISOString()}, ${metadata.state}, ${metadata.cpu}, ${metadata.memory}, ${metadata.diskFree}, ${metadata.swap})
      `;
    } catch (error) {
      throw new Error(`Failed to save metadata to Neon: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async getMetadata(deviceId: string, limit: number = 100): Promise<MetadataRecord[]> {
    try {
      const results = await this.sql`
        SELECT device_id, timestamp, state, cpu, memory, disk_free, swap
        FROM state_metadata
        WHERE device_id = ${deviceId}
        ORDER BY timestamp DESC
        LIMIT ${limit}
      `;

      return results.map((row: any) => ({
        deviceId: row.device_id,
        timestamp: new Date(row.timestamp),
        state: row.state,
        cpu: parseFloat(row.cpu),
        memory: parseFloat(row.memory),
        diskFree: parseFloat(row.disk_free),
        swap: parseFloat(row.swap)
      }));
    } catch (error) {
      throw new Error(`Failed to get metadata from Neon: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async getStateHistory(deviceId: string, limit: number = 100): Promise<StateTransition[]> {
    try {
      const results = await this.sql`
        SELECT from_state, to_state, timestamp, reason
        FROM state_transitions
        WHERE device_id = ${deviceId}
        ORDER BY timestamp DESC
        LIMIT ${limit}
      `;

      return results.map((row: any) => ({
        from: row.from_state,
        to: row.to_state,
        timestamp: new Date(row.timestamp),
        reason: row.reason || '',
        metrics: {} as any // Metrics not stored in transitions table
      }));
    } catch (error) {
      throw new Error(`Failed to get state history from Neon: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async saveStateTransition(
    deviceId: string,
    fromState: string,
    toState: string,
    reason: string
  ): Promise<void> {
    try {
      await this.sql`
        INSERT INTO state_transitions (device_id, from_state, to_state, timestamp, reason)
        VALUES (${deviceId}, ${fromState}, ${toState}, ${new Date().toISOString()}, ${reason})
      `;
    } catch (error) {
      throw new Error(`Failed to save state transition to Neon: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
}

