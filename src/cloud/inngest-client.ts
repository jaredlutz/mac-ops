// Optional import - only used if Inngest is configured
let Inngest: any;
try {
  Inngest = require('inngest').Inngest;
} catch {
  // Inngest not installed, will fail gracefully
}
import type { MetadataRecord, SyncEvent } from './types.js';

export class InngestClient {
  private inngest: any;
  private eventKey: string;
  private baseUrl: string;

  constructor(eventKey: string, baseUrl: string) {
    if (!Inngest) {
      throw new Error('inngest is not installed. Install it to use Inngest workflows.');
    }
    this.eventKey = eventKey;
    this.baseUrl = baseUrl;
    this.inngest = new Inngest({
      id: 'mac-ops',
      eventKey: this.eventKey
    });
  }

  async triggerSync(deviceId: string, metadata: MetadataRecord): Promise<void> {
    try {
      await this.inngest.send({
        name: 'sync/metadata',
        data: {
          deviceId,
          metadata
        }
      });
    } catch (error) {
      throw new Error(`Failed to trigger Inngest sync: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async registerWorkflows(): Promise<void> {
    // Workflows are registered in inngest/functions/
    // This is a placeholder for future workflow registration
  }
}

