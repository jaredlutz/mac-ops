'use client';

import { useEffect, useState } from 'react';
import { getState } from '@/lib/api';
import type { SystemState } from '@/lib/types';

export function StateIndicator() {
  const [state, setState] = useState<SystemState>('NORMAL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchState = async () => {
      try {
        const data = await getState();
        setState(data.currentState);
      } catch (error) {
        console.error('Failed to fetch state:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchState();
    const interval = setInterval(fetchState, 5000); // Refresh every 5 seconds

    return () => clearInterval(interval);
  }, []);

  const getStateColor = (state: SystemState): string => {
    switch (state) {
      case 'NORMAL':
        return 'bg-green-500';
      case 'WARNING':
        return 'bg-yellow-500';
      case 'CRITICAL':
        return 'bg-red-500';
      case 'RECOVERY':
        return 'bg-blue-500';
      default:
        return 'bg-gray-500';
    }
  };

  const getStateLabel = (state: SystemState): string => {
    switch (state) {
      case 'NORMAL':
        return 'Normal';
      case 'WARNING':
        return 'Warning';
      case 'CRITICAL':
        return 'Critical';
      case 'RECOVERY':
        return 'Recovery';
      default:
        return 'Unknown';
    }
  };

  if (loading) {
    return <div className="animate-pulse bg-gray-200 h-8 w-24 rounded"></div>;
  }

  return (
    <div className="flex items-center gap-2">
      <div className={`${getStateColor(state)} w-3 h-3 rounded-full animate-pulse`}></div>
      <span className="font-semibold text-lg">{getStateLabel(state)}</span>
    </div>
  );
}

