import type { StatusResponse, DiskAnalysis, ApiResponse, StateResponse, StateHistoryResponse, SyncIntervalResponse, ActionRunResponse, SnapshotRollbackResponse, SystemState } from './types';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3030';

async function fetchAPI<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `HTTP error! status: ${response.status}`);
  }

  return response.json();
}

export async function getStatus(): Promise<StatusResponse> {
  return fetchAPI<StatusResponse>('/api/status');
}

export async function getAnalysis(full = false, category?: string): Promise<{ success: boolean; analysis: DiskAnalysis }> {
  const params = new URLSearchParams();
  if (full) params.append('full', 'true');
  if (category) params.append('category', category);
  return fetchAPI(`/api/analysis?${params.toString()}`);
}

export async function fixRenderers(threshold = 180): Promise<ApiResponse> {
  return fetchAPI<ApiResponse>('/api/fix/renderers', {
    method: 'POST',
    body: JSON.stringify({ threshold }),
  });
}

export async function fixVisuals(reduce = true): Promise<ApiResponse> {
  return fetchAPI<ApiResponse>('/api/fix/visuals', {
    method: 'POST',
    body: JSON.stringify({ reduce }),
  });
}

export async function fixDNS(): Promise<ApiResponse> {
  return fetchAPI<ApiResponse>('/api/fix/dns', {
    method: 'POST',
  });
}

export async function fixCaches(): Promise<ApiResponse> {
  return fetchAPI<ApiResponse>('/api/fix/caches', {
    method: 'POST',
  });
}

export async function fixDisk(includeRisky = false): Promise<ApiResponse> {
  return fetchAPI<ApiResponse>('/api/fix/disk', {
    method: 'POST',
    body: JSON.stringify({ includeRisky }),
  });
}

export async function fixSpotlight(state: 'on' | 'off', path: string): Promise<ApiResponse> {
  return fetchAPI<ApiResponse>('/api/fix/spotlight', {
    method: 'POST',
    body: JSON.stringify({ state, path }),
  });
}

export async function applyProfile(profile: 'coding' | 'normal'): Promise<ApiResponse> {
  return fetchAPI<ApiResponse>(`/api/profile/${profile}`, {
    method: 'POST',
  });
}

// State Machine API
export async function getState(): Promise<StateResponse> {
  return fetchAPI<StateResponse>('/api/state');
}

export async function getStateHistory(limit?: number): Promise<StateHistoryResponse> {
  const params = new URLSearchParams();
  if (limit) params.append('limit', limit.toString());
  return fetchAPI<StateHistoryResponse>(`/api/state/history?${params.toString()}`);
}

export async function getMetrics(): Promise<StatusResponse & { state: SystemState }> {
  return fetchAPI<StatusResponse & { state: SystemState }>('/api/metrics');
}

export async function getSyncInterval(): Promise<SyncIntervalResponse> {
  return fetchAPI<SyncIntervalResponse>('/api/sync/interval');
}

export async function runAction(action: string, parameters: Record<string, any>, dryRun?: boolean): Promise<ActionRunResponse> {
  return fetchAPI<ActionRunResponse>('/api/action/run', {
    method: 'POST',
    body: JSON.stringify({ action, parameters, dryRun }),
  });
}

export async function rollbackSnapshot(snapshotId: string, confirm: boolean): Promise<SnapshotRollbackResponse> {
  return fetchAPI<SnapshotRollbackResponse>('/api/snapshot/rollback', {
    method: 'POST',
    body: JSON.stringify({ snapshotId, confirm }),
  });
}

