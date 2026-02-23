'use client';

import { useEffect, useState } from 'react';
import { getSyncInterval } from '@/lib/api';
import type { SyncIntervalResponse } from '@/lib/types';

export function SyncStatus() {
  const [syncInfo, setSyncInfo] = useState<SyncIntervalResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSyncInfo = async () => {
      try {
        const data = await getSyncInterval();
        setSyncInfo(data);
      } catch (error) {
        console.error('Failed to fetch sync info:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchSyncInfo();
    const interval = setInterval(fetchSyncInfo, 10000); // Refresh every 10 seconds

    return () => clearInterval(interval);
  }, []);

  const formatInterval = (ms: number | null): string => {
    if (!ms) return 'N/A';
    if (ms < 60000) return `${Math.round(ms / 1000)}s`;
    if (ms < 3600000) return `${Math.round(ms / 60000)}m`;
    return `${Math.round(ms / 3600000)}h`;
  };

  const formatNextSync = (date: Date | null): string => {
    if (!date) return 'N/A';
    const now = new Date();
    const diff = date.getTime() - now.getTime();
    if (diff < 0) return 'Now';
    return `in ${formatInterval(diff)}`;
  };

  if (loading) {
    return <div className="animate-pulse bg-gray-200 h-20 w-full rounded"></div>;
  }

  if (!syncInfo) {
    return <div className="text-gray-500">Sync engine not initialized</div>;
  }

  return (
    <div className="bg-white rounded-lg shadow p-4">
      <h3 className="font-semibold text-lg mb-2">Sync Status</h3>
      <div className="space-y-2">
        <div className="flex justify-between">
          <span className="text-gray-600">Interval:</span>
          <span className="font-mono">{formatInterval(syncInfo.currentInterval)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-600">State:</span>
          <span className="font-semibold">{syncInfo.state}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-600">Status:</span>
          <span className={syncInfo.isPaused ? 'text-yellow-600' : 'text-green-600'}>
            {syncInfo.isPaused ? `Paused: ${syncInfo.pauseReason || 'Unknown'}` : 'Active'}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-600">Next Sync:</span>
          <span className="font-mono">{formatNextSync(syncInfo.nextSyncTime)}</span>
        </div>
      </div>
    </div>
  );
}

