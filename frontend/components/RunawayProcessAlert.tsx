'use client';

import { useState } from 'react';

interface RunawayProcess {
  pid: number;
  name: string;
  cpu: number;
  duration: number;
}

interface RunawayProcessAlertProps {
  process: RunawayProcess;
}

export default function RunawayProcessAlert({ process }: RunawayProcessAlertProps) {
  const [killing, setKilling] = useState(false);
  const [killed, setKilled] = useState(false);

  const formatDuration = (ms: number): string => {
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}m ${seconds}s`;
  };

  const handleKill = async () => {
    setKilling(true);
    try {
      const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3030';
      const response = await fetch(`${API_BASE_URL}/api/kill-process`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pid: process.pid })
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to kill process');
      }
      
      if (!data.success) {
        throw new Error(data.error || 'Process kill failed');
      }
      
      setKilled(true);
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    } catch (error) {
      console.error('Failed to kill process:', error);
      setKilling(false);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      alert(`Failed to kill process: ${errorMessage}\n\nYou can kill it manually using: kill -9 ${process.pid}`);
    }
  };

  if (killed) {
    return (
      <div className="bg-green-50 border border-green-200 rounded-2xl p-6 mb-6">
        <div className="flex items-center gap-3">
          <span className="text-2xl">✅</span>
          <div>
            <h3 className="font-semibold text-green-900">Process Terminated</h3>
            <p className="text-sm text-green-700">The runaway process has been killed.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-red-50 border-2 border-red-500 rounded-2xl p-6 mb-6 animate-pulse">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 flex-1">
          <span className="text-3xl">🚨</span>
          <div className="flex-1">
            <h3 className="font-semibold text-red-900 text-lg mb-2">
              Runaway Process Detected
            </h3>
            <div className="space-y-1 text-sm text-red-800">
              <p>
                <strong>Process:</strong> {process.name} (PID: {process.pid})
              </p>
              <p>
                <strong>CPU Usage:</strong> {process.cpu.toFixed(1)}%
              </p>
              <p>
                <strong>Duration:</strong> {formatDuration(process.duration)}
              </p>
              <p className="text-xs text-red-600 mt-2">
                This process has been consuming excessive CPU for over 2 minutes.
              </p>
            </div>
          </div>
        </div>
        <button
          onClick={handleKill}
          disabled={killing}
          className="px-6 py-3 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white rounded-xl font-semibold transition-colors whitespace-nowrap"
        >
          {killing ? 'Killing...' : 'Kill Process'}
        </button>
      </div>
    </div>
  );
}

