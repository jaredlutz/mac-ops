import { serve } from 'inngest/next';
import { Inngest } from 'inngest';
import { syncMetadata } from './functions/sync-metadata';
import { retrySync } from './functions/retry-sync';

export default serve({
  client: new Inngest({ id: 'mac-ops' }),
  functions: [syncMetadata, retrySync],
});

