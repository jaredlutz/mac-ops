'use client';

import type { HealthStatus } from '@/lib/types';

interface HealthStatusProps {
  health: HealthStatus;
}

export default function HealthStatusComponent({ health }: HealthStatusProps) {
  const statusConfig = {
    good: {
      title: 'System Healthy',
      borderColor: 'border-gray-200',
    },
    warning: {
      title: 'System Warnings',
      borderColor: 'border-gray-400',
    },
    critical: {
      title: 'Critical Issues',
      borderColor: 'border-black',
    },
  };

  const config = statusConfig[health.level];

  return (
    <div className={`border border-gray-200 bg-white rounded-2xl p-8 ${config.borderColor}`}>
      <h2 className="text-xl font-light mb-6 text-black">{config.title}</h2>
      {health.issues.length > 0 ? (
        <ul className="space-y-3">
          {health.issues.map((issue, index) => (
            <li key={index} className="flex items-start gap-3 text-gray-600">
              <span className="mt-1 text-black">•</span>
              <span className="font-light">{issue}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-gray-500 font-light">All systems operating normally</p>
      )}
    </div>
  );
}

