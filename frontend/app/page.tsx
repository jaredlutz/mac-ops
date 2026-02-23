'use client';

import { useEffect, useState } from 'react';
import { getStatus } from '@/lib/api';
import type { StatusResponse } from '@/lib/types';
import StatusCard from '@/components/StatusCard';
import HealthStatus from '@/components/HealthStatus';
import ActionsPanel from '@/components/ActionsPanel';
import RunawayProcessAlert from '@/components/RunawayProcessAlert';
import BuildStatusCard from '@/components/BuildStatusCard';
import MemoryBreakdown from '@/components/MemoryBreakdown';
import GitReposBadge from '@/components/GitReposBadge';
import Link from 'next/link';

export default function Dashboard() {
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStatus = async () => {
    try {
      const data = await getStatus();
      setStatus(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch status');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    // Auto-refresh every 5 seconds
    const interval = setInterval(fetchStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  const getColor = (value: number, thresholds: { good: number; warning: number }, reverse = false) => {
    // reverse=true means lower is worse (like free space)
    if (reverse) {
      if (value <= thresholds.warning) return 'red';
      if (value <= thresholds.good) return 'yellow';
      return 'green';
    }
    // Normal: higher is worse (like CPU, percent)
    if (value >= thresholds.warning) return 'red';
    if (value >= thresholds.good) return 'yellow';
    return 'green';
  };

  if (loading && !status) {
    return (
      <div className="min-h-screen bg-white p-8 md:p-12">
        <div className="max-w-7xl mx-auto">
          <div className="animate-pulse space-y-6">
            <div className="h-12 bg-gray-100 rounded w-1/3"></div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-40 bg-gray-50 rounded-2xl"></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error && !status) {
    return (
      <div className="min-h-screen bg-white p-8 md:p-12">
        <div className="max-w-7xl mx-auto">
          <div className="text-center py-20">
            <h1 className="text-3xl font-light text-black mb-4">Error</h1>
            <p className="text-gray-600 mb-4 font-light">{error}</p>
            <p className="text-sm text-gray-500 mb-6 font-light">
              Make sure the mac-ops server is running on port 3030
            </p>
            <button
              onClick={fetchStatus}
              className="px-8 py-3 bg-black text-white rounded-2xl hover:bg-gray-900 font-light transition-colors"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!status) return null;

  const { snapshot, health } = status;

  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-7xl mx-auto p-8 md:p-12 space-y-12">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-5xl font-light text-black mb-2">
              mac-ops
            </h1>
            <p className="text-gray-500 font-light">
              Mac Performance Monitor
            </p>
          </div>
          <Link
            href="/analysis"
            className="px-6 py-3 border border-gray-200 hover:border-black rounded-2xl font-light transition-all hover:shadow-lg text-black"
          >
            Disk Analysis
          </Link>
        </div>

        <div className="text-xs text-gray-400 font-light uppercase tracking-wider">
          Last updated: {new Date(status.timestamp).toLocaleTimeString()}
        </div>

        {/* Runaway Process Alert */}
        {snapshot.runawayProcess && (
          <RunawayProcessAlert process={snapshot.runawayProcess} />
        )}

        {/* Status Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatusCard
            title="CPU Usage"
            value={`${snapshot.cpuLoad}%`}
            label="Current Load"
            color={getColor(snapshot.cpuLoad, { good: 60, warning: 80 })}
          />
          <StatusCard
            title="WindowServer"
            value={`${snapshot.windowServerCPU}%`}
            label="CPU Usage"
            color={getColor(snapshot.windowServerCPU, { good: 15, warning: 30 })}
          />
          <StatusCard
            title="Memory"
            value={`${snapshot.memUsedGB}/${snapshot.memTotalGB} GB`}
            label={
              snapshot.memoryPercent 
                ? `${snapshot.memoryPercent.toFixed(0)}% • ${snapshot.swapUsedGB > 0 ? `Swap: ${snapshot.swapUsedGB.toFixed(2)} GB` : 'No Swap'}`
                : snapshot.swapUsedGB > 0 
                ? `Swap: ${snapshot.swapUsedGB.toFixed(2)} GB` 
                : 'No Swap'
            }
            color={getColor(snapshot.swapUsedGB, { good: 1, warning: 2 }, true)}
          />
          {snapshot.diskUsage && (
            <StatusCard
              title="Disk Usage"
              value={`Free: ${snapshot.diskUsage.free} GB`}
              label={
                <>
                  Used: {snapshot.diskUsage.used}/{snapshot.diskUsage.total} GB
                  {snapshot.diskUsage.percent !== undefined && (
                    <span className="text-gray-500"> • {snapshot.diskUsage.percent.toFixed(1)}% used</span>
                  )}
                  {snapshot.diskGrowthRate !== undefined && snapshot.diskGrowthRate > 0 && (
                    <span className={`block text-xs mt-1 ${snapshot.diskGrowthRate > 2 * 1024 * 1024 * 1024 ? 'text-red-600' : snapshot.diskGrowthRate > 1024 * 1024 * 1024 ? 'text-yellow-600' : 'text-gray-500'}`}>
                      ↗️ Growing at {(snapshot.diskGrowthRate / (1024 * 1024 * 1024)).toFixed(2)} GB/hr
                    </span>
                  )}
                </>
              }
              color={getColor(snapshot.diskUsage.free, { good: 20, warning: 10 }, true)}
            />
          )}
        </div>

        {/* Health Status */}
        <HealthStatus health={health} />

        {/* Additional Metrics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Build Status */}
          {(snapshot.isBuilding !== undefined || snapshot.buildType) && (
            <BuildStatusCard
              isBuilding={snapshot.isBuilding || false}
              buildType={snapshot.buildType}
              buildCacheSize={snapshot.buildCacheSize}
              buildCacheGrowthRate={snapshot.buildCacheGrowthRate}
              buildCacheSurge={snapshot.buildCacheSurge}
            />
          )}

          {/* Memory Breakdown */}
          {snapshot.memoryBreakdown && (
            <MemoryBreakdown
              activeGB={snapshot.memoryBreakdown.activeGB}
              wiredGB={snapshot.memoryBreakdown.wiredGB}
              compressedGB={snapshot.memoryBreakdown.compressedGB}
              swapGB={snapshot.swapUsedGB}
              totalGB={snapshot.memTotalGB}
            />
          )}

          {/* Git Repos Badge */}
          {snapshot.uncommittedRepos !== undefined && snapshot.uncommittedRepos > 0 && (
            <GitReposBadge count={snapshot.uncommittedRepos} />
          )}
        </div>

        {/* Actions Panel */}
        <div className="border border-gray-200 bg-white rounded-2xl p-8 md:p-12">
          <ActionsPanel />
        </div>

        {/* Recommendations */}
        {health.level !== 'good' && (
          <div className="border border-gray-300 bg-white rounded-2xl p-8">
            <h3 className="text-lg font-light text-black mb-4">
              Recommendations
            </h3>
            <ul className="space-y-2 text-gray-600 font-light">
              {snapshot.diskUsage && snapshot.diskUsage.percent > 85 && (
                <li>• Run disk analysis and optimization to free up space</li>
              )}
              {(snapshot.cpuLoad > 80 || snapshot.windowServerCPU > 30) && (
                <li>• Kill high-CPU renderer processes and reduce visual effects</li>
              )}
              {snapshot.swapUsedGB > 0.5 && (
                <li>• Clean caches to free up memory</li>
              )}
              <li>• Apply the coding profile for development work</li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
