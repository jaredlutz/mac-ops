'use client';

import { useState } from 'react';

interface MemoryBreakdownProps {
  activeGB: number;
  wiredGB: number;
  compressedGB: number;
  swapGB: number;
  totalGB: number;
}

export default function MemoryBreakdown({
  activeGB,
  wiredGB,
  compressedGB,
  swapGB,
  totalGB
}: MemoryBreakdownProps) {
  const [expanded, setExpanded] = useState(false);

  const totalUsed = activeGB + wiredGB + compressedGB;
  const freeGB = totalGB - totalUsed;

  // Calculate percentages for visualization
  const activePercent = (activeGB / totalGB) * 100;
  const wiredPercent = (wiredGB / totalGB) * 100;
  const compressedPercent = (compressedGB / totalGB) * 100;
  const freePercent = (freeGB / totalGB) * 100;

  return (
    <div className="border border-gray-200 bg-white rounded-2xl p-6">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between text-left"
      >
        <h3 className="text-xs font-medium uppercase tracking-widest text-gray-500">
          Memory Breakdown
        </h3>
        <span className="text-gray-400">{expanded ? '−' : '+'}</span>
      </button>

      {expanded && (
        <div className="mt-4 space-y-4">
          {/* Visual breakdown bar */}
          <div className="h-8 rounded-lg overflow-hidden flex">
            {freePercent > 0 && (
              <div
                className="bg-green-200"
                style={{ width: `${freePercent}%` }}
                title={`Free: ${freeGB.toFixed(1)} GB`}
              />
            )}
            {activePercent > 0 && (
              <div
                className="bg-blue-300"
                style={{ width: `${activePercent}%` }}
                title={`Active: ${activeGB.toFixed(2)} GB`}
              />
            )}
            {wiredPercent > 0 && (
              <div
                className="bg-purple-300"
                style={{ width: `${wiredPercent}%` }}
                title={`Wired: ${wiredGB.toFixed(2)} GB`}
              />
            )}
            {compressedPercent > 0 && (
              <div
                className="bg-orange-300"
                style={{ width: `${compressedPercent}%` }}
                title={`Compressed: ${compressedGB.toFixed(2)} GB`}
              />
            )}
            {swapGB > 0 && (
              <div
                className="bg-red-300"
                style={{ width: `${(swapGB / totalGB) * 100}%` }}
                title={`Swap: ${swapGB.toFixed(2)} GB`}
              />
            )}
          </div>

          {/* Legend and details */}
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-green-200 rounded"></div>
              <span className="text-gray-600">Free: {freeGB.toFixed(1)} GB</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-blue-300 rounded"></div>
              <span className="text-gray-600">Active: {activeGB.toFixed(2)} GB</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-purple-300 rounded"></div>
              <span className="text-gray-600">Wired: {wiredGB.toFixed(2)} GB</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-orange-300 rounded"></div>
              <span className="text-gray-600">
                Compressed: {compressedGB.toFixed(2)} GB
                {compressedGB > 1 && (
                  <span className="text-orange-600 ml-1">⚠️</span>
                )}
              </span>
            </div>
            {swapGB > 0 && (
              <div className="flex items-center gap-2 col-span-2">
                <div className="w-4 h-4 bg-red-300 rounded"></div>
                <span className={`${swapGB > 2 ? 'text-red-600 font-semibold' : swapGB > 1 ? 'text-yellow-600' : 'text-gray-600'}`}>
                  Swap: {swapGB.toFixed(2)} GB
                  {swapGB > 2 && <span className="ml-1">🚨</span>}
                </span>
              </div>
            )}
          </div>

          {/* Memory pressure indicator */}
          {(compressedGB > 1 || swapGB > 1) && (
            <div className="pt-3 border-t border-gray-100">
              <div className="text-xs text-gray-600">
                {compressedGB > 1 && (
                  <p className="mb-1">
                    ⚠️ High compressed memory ({compressedGB.toFixed(2)} GB) indicates memory pressure
                  </p>
                )}
                {swapGB > 1 && (
                  <p>
                    {swapGB > 2 ? '🚨' : '⚠️'} Swap usage ({swapGB.toFixed(2)} GB) indicates system is under memory pressure
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

