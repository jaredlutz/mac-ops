import { Inngest } from 'inngest';

async function getNeonStore() {
  const module = await import('../../src/storage/neon-store');
  return module.getNeonStore();
}

const inngest = new Inngest({ id: 'mac-ops' });

export const retrySync = inngest.createFunction(
  { id: 'retry-sync', retries: 3 },
  { event: 'sync/retry' },
  async ({ event, step }) => {
    const { deviceId, metadata } = event.data;

    await step.run('retry-save-to-neon', async () => {
      const neonStore = getNeonStore();
      await neonStore.saveMetadata(metadata);
    });
  }
);

