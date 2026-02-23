'use client';

interface BuildStatusCardProps {
  isBuilding: boolean;
  buildType?: string;
  buildCacheSize?: number;
  buildCacheGrowthRate?: number;
  buildCacheSurge?: boolean;
}

export default function BuildStatusCard({
  isBuilding,
  buildType,
  buildCacheSize,
  buildCacheGrowthRate,
  buildCacheSurge
}: BuildStatusCardProps) {
  const formatBytes = (bytes: number | undefined): string => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1000;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const formatGrowthRate = (bytesPerHour: number | undefined): string => {
    if (!bytesPerHour || bytesPerHour === 0) return '0 B/hr';
    return formatBytes(bytesPerHour) + '/hr';
  };

  const getBuildTypeIcon = (type?: string): string => {
    switch (type) {
      case 'xcode':
        return '🔨';
      case 'npm':
        return '📦';
      case 'make':
        return '⚙️';
      default:
        return '🔧';
    }
  };

  const getBuildTypeLabel = (type?: string): string => {
    switch (type) {
      case 'xcode':
        return 'Xcode';
      case 'npm':
        return 'npm';
      case 'make':
        return 'Make';
      default:
        return 'Build';
    }
  };

  return (
    <div className="border border-gray-200 bg-white rounded-2xl p-6">
      <h3 className="text-xs font-medium uppercase tracking-widest text-gray-500 mb-4">
        Build Status
      </h3>
      
      {isBuilding ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-2xl animate-pulse">{getBuildTypeIcon(buildType)}</span>
            <div>
              <div className="font-semibold text-black">
                Building ({getBuildTypeLabel(buildType)})
              </div>
              <div className="text-sm text-gray-500">Active build detected</div>
            </div>
          </div>

          {buildCacheSize !== undefined && buildCacheSize > 0 && (
            <div className="pt-3 border-t border-gray-100">
              <div className="text-sm text-gray-600 mb-1">
                <strong>Cache Size:</strong> {formatBytes(buildCacheSize)}
              </div>
              {buildCacheGrowthRate !== undefined && buildCacheGrowthRate > 0 && (
                <div className="text-sm text-gray-600">
                  <strong>Growth Rate:</strong>{' '}
                  <span className={buildCacheSurge ? 'text-red-600 font-semibold' : ''}>
                    {formatGrowthRate(buildCacheGrowthRate)}
                  </span>
                </div>
              )}
              {buildCacheSurge && (
                <div className="mt-2 text-xs text-red-600 font-semibold">
                  ⚠️ Cache surge detected (CRITICAL)
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <span className="text-2xl">✅</span>
          <div>
            <div className="font-semibold text-gray-700">No Active Builds</div>
            <div className="text-sm text-gray-500">System idle</div>
          </div>
        </div>
      )}
    </div>
  );
}

