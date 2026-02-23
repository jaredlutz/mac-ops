import { Inngest } from 'inngest';

async function getNeonStore() {
  const module = await import('../../src/storage/neon-store');
  return module.getNeonStore();
}

const inngest = new Inngest({ id: 'mac-ops' });

export const syncMetadata = inngest.createFunction(
  { id: 'sync-metadata' },
  { event: 'sync/metadata' },
  async ({ event, step }) => {
    const { deviceId, metadata } = event.data;

    await step.run('save-to-neon', async () => {
      const neonStore = getNeonStore();
      await neonStore.saveMetadata(metadata);
    });

    // If this is a state transition, also save to transitions table
    if (metadata.state) {
      await step.run('save-state-transition', async () => {
        const neonStore = getNeonStore();
        // This would need the previous state, which we'd track
        // For now, just save the metadata
      });
    }
  }
);

