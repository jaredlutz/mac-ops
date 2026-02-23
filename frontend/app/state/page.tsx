'use client';

import { StateIndicator } from '@/components/StateIndicator';
import { SyncStatus } from '@/components/SyncStatus';
import { StateHistory } from '@/components/StateHistory';

export default function StatePage() {
  return (
    <div className="container mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-8">System State</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold mb-4">Current State</h2>
          <StateIndicator />
        </div>
        
        <SyncStatus />
      </div>

      <div className="mt-6">
        <StateHistory />
      </div>
    </div>
  );
}

