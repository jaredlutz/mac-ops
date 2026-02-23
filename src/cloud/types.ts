import type { SystemState } from '../core/state-machine.js';

export interface MetadataRecord {
  deviceId: string;
  timestamp: Date;
  state: SystemState;
  cpu: number;
  memory: number;
  diskFree: number;
  swap: number;
}

export interface QueueMessage {
  deviceId: string;
  metadata: MetadataRecord;
  timestamp: Date;
}

export interface SyncEvent {
  name: 'sync/metadata';
  data: {
    deviceId: string;
    metadata: MetadataRecord;
  };
}

