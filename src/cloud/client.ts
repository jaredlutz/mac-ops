import type { MetadataRecord } from './types.js';
import { NeonClient } from './neon-client.js';
import { UpstashQueueClient } from './upstash-client.js';
import { InngestClient } from './inngest-client.js';

export interface CloudClientConfig {
  neonConnectionString: string;
  upstashQueueUrl: string;
  upstashQueueToken: string;
  inngestEventKey: string;
  inngestBaseUrl: string;
  deviceId: string;
}

export class CloudClient {
  private neonClient: NeonClient;
  private upstashClient: UpstashQueueClient;
  private inngestClient: InngestClient;
  private deviceId: string;
  private isOnline: boolean = true;

  constructor(config: CloudClientConfig) {
    this.deviceId = config.deviceId;
    this.neonClient = new NeonClient({
      connectionString: config.neonConnectionString
    });
    this.upstashClient = new UpstashQueueClient(
      config.upstashQueueUrl,
      config.upstashQueueToken
    );
    this.inngestClient = new InngestClient(
      config.inngestEventKey,
      config.inngestBaseUrl
    );
  }

  async syncMetadata(metadata: MetadataRecord): Promise<void> {
    try {
      // Check online status
      if (this.isOnline) {
        try {
          // Try to sync via Inngest
          await this.inngestClient.triggerSync(this.deviceId, metadata);
          
          // Also save directly to Neon
          await this.neonClient.saveMetadata(metadata);
        } catch (error) {
          // If sync fails, queue for later
          this.isOnline = false;
          await this.queueForSync(metadata);
        }
      } else {
        // Offline: queue for later
        await this.queueForSync(metadata);
      }
    } catch (error) {
      // Queue as fallback
      await this.queueForSync(metadata);
    }
  }

  async queueForSync(metadata: MetadataRecord): Promise<void> {
    try {
      await this.upstashClient.enqueue({
        deviceId: this.deviceId,
        metadata,
        timestamp: new Date()
      });
    } catch (error) {
      console.error('Failed to queue metadata for sync:', error);
    }
  }

  async flushQueue(): Promise<void> {
    try {
      let message = await this.upstashClient.dequeue();
      let processed = 0;

      while (message) {
        try {
          await this.inngestClient.triggerSync(message.deviceId, message.metadata);
          await this.neonClient.saveMetadata(message.metadata);
          processed++;
        } catch (error) {
          // Re-queue if sync fails
          await this.upstashClient.enqueue(message);
          break;
        }

        message = await this.upstashClient.dequeue();
      }

      if (processed > 0) {
        this.isOnline = true; // Mark as online if we successfully synced
      }
    } catch (error) {
      console.error('Failed to flush queue:', error);
    }
  }

  getLastSyncTime(): Date | null {
    // This would be tracked in a separate store
    // For now, return null
    return null;
  }

  isOnlineStatus(): boolean {
    return this.isOnline;
  }

  setOnlineStatus(online: boolean): void {
    this.isOnline = online;
  }
}

