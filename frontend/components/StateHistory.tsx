'use client';

import { useEffect, useState } from 'react';
import { getStateHistory } from '@/lib/api';
import type { StateTransition } from '@/lib/types';

export function StateHistory() {
  const [transitions, setTransitions] = useState<StateTransition[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const data = await getStateHistory(50);
        setTransitions(data.transitions);
      } catch (error) {
        console.error('Failed to fetch state history:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchHistory();
    const interval = setInterval(fetchHistory, 30000); // Refresh every 30 seconds

    return () => clearInterval(interval);
  }, []);

  const formatDate = (date: Date | string): string => {
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toLocaleString();
  };

  const getStateColor = (state: string): string => {
    switch (state) {
      case 'NORMAL':
        return 'text-green-600';
      case 'WARNING':
        return 'text-yellow-600';
      case 'CRITICAL':
        return 'text-red-600';
      case 'RECOVERY':
        return 'text-blue-600';
      default:
        return 'text-gray-600';
    }
  };

  if (loading) {
    return <div className="animate-pulse bg-gray-200 h-64 w-full rounded"></div>;
  }

  return (
    <div className="bg-white rounded-lg shadow p-4">
      <h3 className="font-semibold text-lg mb-4">State History</h3>
      {transitions.length === 0 ? (
        <div className="text-gray-500 text-center py-8">No state transitions recorded</div>
      ) : (
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {transitions.map((transition, index) => (
            <div key={index} className="border-b pb-2 last:border-b-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className={`font-semibold ${getStateColor(transition.from)}`}>
                    {transition.from}
                  </span>
                  <span className="text-gray-400">→</span>
                  <span className={`font-semibold ${getStateColor(transition.to)}`}>
                    {transition.to}
                  </span>
                </div>
                <span className="text-sm text-gray-500">
                  {formatDate(transition.timestamp)}
                </span>
              </div>
              {transition.reason && (
                <div className="text-sm text-gray-600 mt-1">{transition.reason}</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

