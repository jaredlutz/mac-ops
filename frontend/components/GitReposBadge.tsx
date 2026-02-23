'use client';

import { useState } from 'react';

interface GitReposBadgeProps {
  count: number;
}

export default function GitReposBadge({ count }: GitReposBadgeProps) {
  const [expanded, setExpanded] = useState(false);

  if (count === 0) {
    return null;
  }

  return (
    <div className="border border-gray-200 bg-white rounded-2xl p-4">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between text-left"
      >
        <div className="flex items-center gap-2">
          <span className="text-xl">📝</span>
          <div>
            <div className="font-semibold text-black">
              {count} Uncommitted {count === 1 ? 'Repo' : 'Repos'}
            </div>
            <div className="text-xs text-gray-500">WARNING state trigger</div>
          </div>
        </div>
        <span className="text-gray-400">{expanded ? '−' : '+'}</span>
      </button>

      {expanded && (
        <div className="mt-3 pt-3 border-t border-gray-100">
          <p className="text-sm text-gray-600 mb-2">
            You have uncommitted changes in {count} {count === 1 ? 'repository' : 'repositories'}.
          </p>
          <p className="text-xs text-gray-500">
            Run <code className="bg-gray-100 px-2 py-1 rounded">macops state</code> to see details, or check your git repos.
          </p>
        </div>
      )}
    </div>
  );
}

