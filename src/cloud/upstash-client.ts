// Optional import - only used if Upstash is configured
let Queue: any;
try {
  Queue = require('@upstash/queue').Queue;
} catch {
  // Upstash not installed, will fail gracefully
}
import type { QueueMessage } from './types.js';

export class UpstashQueueClient {
  private queue: any;

  constructor(url: string, token: string) {
    if (!Queue) {
      throw new Error('@upstash/queue is not installed. Install it to use Upstash Queue.');
    }
    this.queue = new Queue({
      url,
      token
    });
  }

  async enqueue(message: QueueMessage): Promise<void> {
    try {
      await this.queue.push(JSON.stringify(message));
    } catch (error) {
      throw new Error(`Failed to enqueue message: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async dequeue(): Promise<QueueMessage | null> {
    try {
      const message = await this.queue.pop();
      if (!message) {
        return null;
      }
      return JSON.parse(message as string) as QueueMessage;
    } catch (error) {
      return null;
    }
  }

  async peek(): Promise<QueueMessage | null> {
    try {
      const message = await this.queue.peek();
      if (!message) {
        return null;
      }
      return JSON.parse(message as string) as QueueMessage;
    } catch (error) {
      return null;
    }
  }

  async size(): Promise<number> {
    try {
      return await this.queue.length();
    } catch (error) {
      return 0;
    }
  }
}

