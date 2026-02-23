import { NeonClient } from '../cloud/neon-client.js';
import type { MetadataRecord } from '../cloud/types.js';
import type { StateTransition } from '../core/types.js';

let neonStoreInstance: NeonStore | null = null;

export class NeonStore {
  private neonClient: NeonClient | null = null;

  setNeonClient(client: NeonClient): void {
    this.neonClient = client;
  }

  async saveMetadata(metadata: MetadataRecord): Promise<void> {
    if (!this.neonClient) {
      throw new Error('Neon client not initialized');
    }
    await this.neonClient.saveMetadata(metadata);
  }

  async getMetadata(deviceId: string, limit?: number): Promise<MetadataRecord[]> {
    if (!this.neonClient) {
      throw new Error('Neon client not initialized');
    }
    return this.neonClient.getMetadata(deviceId, limit);
  }

  async getStateHistory(deviceId: string, limit?: number): Promise<StateTransition[]> {
    if (!this.neonClient) {
      throw new Error('Neon client not initialized');
    }
    return this.neonClient.getStateHistory(deviceId, limit);
  }

  async saveStateTransition(
    deviceId: string,
    fromState: string,
    toState: string,
    reason: string
  ): Promise<void> {
    if (!this.neonClient) {
      throw new Error('Neon client not initialized');
    }
    await this.neonClient.saveStateTransition(deviceId, fromState, toState, reason);
  }
}

export function getNeonStore(): NeonStore {
  if (!neonStoreInstance) {
    neonStoreInstance = new NeonStore();
  }
  return neonStoreInstance;
}

