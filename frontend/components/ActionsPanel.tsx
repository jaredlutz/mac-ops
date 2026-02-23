'use client';

import { useState } from 'react';
import {
  fixRenderers,
  fixVisuals,
  fixDNS,
  fixCaches,
  fixDisk,
  fixSpotlight,
  applyProfile,
} from '@/lib/api';

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error';
}

export default function ActionsPanel() {
  const [loading, setLoading] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [showConfirm, setShowConfirm] = useState<string | null>(null);
  const [spotlightPath, setSpotlightPath] = useState('');

  const showToast = (message: string, type: 'success' | 'error') => {
    const id = Date.now().toString();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  };

  const handleAction = async (
    action: string,
    fn: () => Promise<any>,
    requiresConfirm = false
  ) => {
    if (requiresConfirm && showConfirm !== action) {
      setShowConfirm(action);
      return;
    }

    setLoading(action);
    setShowConfirm(null);
    try {
      const result = await fn();
      
      // Build detailed success message
      let message = result.message || `${action} completed successfully`;
      
      // Use the message from the API if available (it has better details)
      if (result.message) {
        message = result.message;
      } else {
        // Fallback: Add memory delta info if available
        if (result.memoryDelta) {
          const { memFreedGB, swapFreedGB } = result.memoryDelta;
          if (memFreedGB > 0 || swapFreedGB > 0) {
            const parts = [];
            if (memFreedGB > 0) parts.push(`${memFreedGB.toFixed(2)} GB RAM freed`);
            if (swapFreedGB > 0) parts.push(`${swapFreedGB.toFixed(2)} GB swap freed`);
            if (parts.length > 0) {
              message += ` • ${parts.join(', ')}`;
            }
          } else if (result.killed === 0) {
            message += ' • No high-CPU renderers found';
          } else {
            message += ' • Memory may take a moment to update';
          }
        }
      }
      
      // Add cache size info if available
      if (result.totalSizeFormatted) {
        message = `Freed ${result.totalSizeFormatted} from ${result.cleaned || 0} cache directories`;
        if (result.memoryDelta?.memFreedGB > 0) {
          message += ` • ${result.memoryDelta.memFreedGB.toFixed(2)} GB RAM freed`;
        }
      }
      
      showToast(message, 'success');
      // Refresh status after action
      setTimeout(() => window.location.reload(), 2000);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : `Failed to ${action}`,
        'error'
      );
    } finally {
      setLoading(null);
    }
  };

  const handleSpotlight = async (state: 'on' | 'off') => {
    if (!spotlightPath.trim()) {
      showToast('Please enter a path', 'error');
      return;
    }
    await handleAction(
      `spotlight-${state}`,
      () => fixSpotlight(state, spotlightPath),
      true
    );
  };

  return (
    <div className="space-y-8">
      <h2 className="text-2xl font-light text-black">Actions</h2>

      {/* Toast notifications */}
      <div className="fixed top-6 right-6 z-50 space-y-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`rounded-lg px-6 py-4 shadow-xl border ${
              toast.type === 'success'
                ? 'bg-white border-black text-black'
                : 'bg-black border-black text-white'
            }`}
          >
            {toast.message}
          </div>
        ))}
      </div>

      {/* Confirmation dialog */}
      {showConfirm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-white border border-black rounded-2xl p-8 max-w-md w-full mx-4 shadow-2xl">
            <h3 className="text-xl font-light mb-4 text-black">Confirm Action</h3>
            <p className="mb-6 text-gray-600 font-light">
              Are you sure you want to proceed with this action? Some actions
              may require admin privileges.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowConfirm(null)}
                className="flex-1 px-6 py-3 border border-gray-300 rounded-xl hover:bg-gray-50 font-light transition-colors text-black"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const actionMap: Record<string, () => Promise<any>> = {
                    renderers: () => fixRenderers(),
                    visuals: () => fixVisuals(true),
                    dns: () => fixDNS(),
                    caches: () => fixCaches(),
                    disk: () => fixDisk(false),
                  };
                  const fn = actionMap[showConfirm || ''];
                  if (fn) {
                    await handleAction(showConfirm || '', fn, false);
                  }
                }}
                className="flex-1 px-6 py-3 bg-black text-white rounded-xl hover:bg-gray-900 font-light transition-colors"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Kill Renderers */}
        <button
          onClick={() => handleAction('renderers', () => fixRenderers(), true)}
          disabled={loading !== null}
          className="p-6 bg-white border border-gray-200 hover:border-black disabled:border-gray-200 disabled:opacity-50 text-black rounded-2xl font-light transition-all hover:shadow-lg text-left"
        >
          {loading === 'renderers' ? 'Processing...' : 'Kill High-CPU Renderers'}
        </button>

        {/* Reduce Visuals */}
        <button
          onClick={() => handleAction('visuals', () => fixVisuals(true), false)}
          disabled={loading !== null}
          className="p-6 bg-white border border-gray-200 hover:border-black disabled:border-gray-200 disabled:opacity-50 text-black rounded-2xl font-light transition-all hover:shadow-lg text-left"
        >
          {loading === 'visuals' ? 'Processing...' : 'Reduce Visual Effects'}
        </button>

        {/* Flush DNS */}
        <button
          onClick={() => handleAction('dns', () => fixDNS(), true)}
          disabled={loading !== null}
          className="p-6 bg-white border border-gray-200 hover:border-black disabled:border-gray-200 disabled:opacity-50 text-black rounded-2xl font-light transition-all hover:shadow-lg text-left"
        >
          {loading === 'dns' ? 'Processing...' : 'Flush DNS Cache'}
        </button>

        {/* Clean Caches */}
        <button
          onClick={() => handleAction('caches', () => fixCaches(), true)}
          disabled={loading !== null}
          className="p-6 bg-white border border-gray-200 hover:border-black disabled:border-gray-200 disabled:opacity-50 text-black rounded-2xl font-light transition-all hover:shadow-lg text-left"
        >
          {loading === 'caches' ? 'Processing...' : 'Clean Caches'}
        </button>

        {/* Optimize Disk */}
        <button
          onClick={() => handleAction('disk', () => fixDisk(false), true)}
          disabled={loading !== null}
          className="p-6 bg-white border border-gray-200 hover:border-black disabled:border-gray-200 disabled:opacity-50 text-black rounded-2xl font-light transition-all hover:shadow-lg text-left"
        >
          {loading === 'disk' ? 'Processing...' : 'Optimize Disk'}
        </button>

        {/* Spotlight Control */}
        <div className="p-6 bg-white border border-gray-200 rounded-2xl">
          <label className="block text-sm font-light text-gray-500 mb-3 uppercase tracking-wider">
            Spotlight Control
          </label>
          <input
            type="text"
            value={spotlightPath}
            onChange={(e) => setSpotlightPath(e.target.value)}
            placeholder="Enter path (e.g., ~/code)"
            className="w-full px-4 py-3 border border-gray-200 rounded-xl mb-3 focus:outline-none focus:border-black transition-colors font-light"
          />
          <div className="flex gap-2">
            <button
              onClick={() => handleSpotlight('off')}
              disabled={loading !== null || !spotlightPath.trim()}
              className="flex-1 px-4 py-2 border border-gray-200 hover:border-black disabled:border-gray-200 disabled:opacity-50 text-black rounded-xl text-sm font-light transition-all"
            >
              Disable
            </button>
            <button
              onClick={() => handleSpotlight('on')}
              disabled={loading !== null || !spotlightPath.trim()}
              className="flex-1 px-4 py-2 bg-black hover:bg-gray-900 disabled:bg-gray-300 disabled:opacity-50 text-white rounded-xl text-sm font-light transition-all"
            >
              Enable
            </button>
          </div>
        </div>
      </div>

      {/* Profiles */}
      <div className="mt-8">
        <h3 className="text-lg font-light mb-4 text-black">Profiles</h3>
        <div className="flex gap-4">
          <button
            onClick={() => handleAction('profile-coding', () => applyProfile('coding'), false)}
            disabled={loading !== null}
            className="px-8 py-4 bg-black hover:bg-gray-900 disabled:bg-gray-300 disabled:opacity-50 text-white rounded-2xl font-light transition-all"
          >
            {loading === 'profile-coding' ? 'Applying...' : 'Apply Coding Profile'}
          </button>
          <button
            onClick={() => handleAction('profile-normal', () => applyProfile('normal'), false)}
            disabled={loading !== null}
            className="px-8 py-4 bg-white border border-gray-200 hover:border-black disabled:border-gray-200 disabled:opacity-50 text-black rounded-2xl font-light transition-all"
          >
            {loading === 'profile-normal' ? 'Applying...' : 'Apply Normal Profile'}
          </button>
        </div>
      </div>
    </div>
  );
}
