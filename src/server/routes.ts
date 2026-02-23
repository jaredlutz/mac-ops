import type http from 'node:http';
import { registerRoute } from './router.js';
import { sendJSON, sendError, parseBody } from './utils.js';
import { getHealthStatus, snapshot, enhancedSnapshot } from '../metrics.js';
import { getStateMachine } from '../core/state-machine.js';
import { getSyncEngine } from '../core/sync-engine.js';
import { createSnapshot } from '../core/safety.js';
import { analyzeDisk } from '../actions/analyze-disk.js';
import { killCursorRenderers } from '../actions/kill-cursor.js';
import { setVisuals, getVisuals } from '../actions/reduce-visuals.js';
import { flushDNS } from '../actions/flush-dns.js';
import { spotlight } from '../actions/spotlight.js';
import { cleanCaches } from '../actions/clean-caches.js';
import { optimizeDisk } from '../actions/optimize-disk.js';
import { generateHTML } from './html.js';
import { formatBytes } from '../utils/format-bytes.js';
import {
  killProcessBodySchema,
  fixRenderersBodySchema,
  fixVisualsBodySchema,
  fixDiskBodySchema,
  fixSpotlightBodySchema,
  actionRunBodySchema
} from './schemas.js';
import type { z } from 'zod';

function parseBodyWithSchema<T>(res: http.ServerResponse, body: unknown, schema: z.ZodType<T>): T | null {
  const result = schema.safeParse(body);
  if (!result.success) {
    const msg = result.error.issues.map(i => i.message).join('; ') || 'Validation failed';
    sendError(res, 400, msg);
    return null;
  }
  return result.data;
}

async function handleStatus(_req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const s = await enhancedSnapshot();
  const health = getHealthStatus(s);
  sendJSON(res, 200, { timestamp: new Date().toISOString(), snapshot: s, health });
}

async function handleHealth(_req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  sendJSON(res, 200, { status: 'ok', timestamp: new Date().toISOString() });
}

async function handleState(_req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  try {
    const stateMachine = getStateMachine();
    const currentState = stateMachine.getCurrentState();
    const stateDuration = stateMachine.getStateDuration();
    const lastTransition = stateMachine.getLastTransition();
    const syncEngine = getSyncEngine();
    sendJSON(res, 200, {
      currentState,
      stateDuration,
      lastTransition: lastTransition ? { from: lastTransition.from, to: lastTransition.to, timestamp: lastTransition.timestamp.toISOString(), reason: lastTransition.reason } : null,
      syncInterval: syncEngine ? syncEngine.getCurrentInterval() : null,
      nextSyncTime: syncEngine && typeof (syncEngine as unknown as { getNextSyncTime?: () => Date | null }).getNextSyncTime === 'function' ? (syncEngine as unknown as { getNextSyncTime: () => Date | null }).getNextSyncTime()?.toISOString() ?? null : null
    });
  } catch (error) {
    sendError(res, 500, error instanceof Error ? error.message : 'Failed to get state');
  }
}

async function handleStateHistory(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  try {
    const urlParams = new URL(req.url!, `http://${req.headers.host}`).searchParams;
    const limit = Math.min(parseInt(urlParams.get('limit') || '100', 10) || 100, 500);
    const { getHistoryStore } = await import('../storage/history-store.js');
    const historyStore = getHistoryStore();
    const transitions = await historyStore.getHistory(limit);
    sendJSON(res, 200, {
      transitions: transitions.map(t => ({ from: t.from, to: t.to, timestamp: t.timestamp.toISOString(), reason: t.reason })),
      total: transitions.length
    });
  } catch (error) {
    sendError(res, 500, error instanceof Error ? error.message : 'Failed to get state history');
  }
}

async function handleSyncInterval(_req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  try {
    const stateMachine = getStateMachine();
    const currentState = stateMachine.getCurrentState();
    const syncEngine = getSyncEngine();
    if (!syncEngine) {
      sendJSON(res, 200, { currentInterval: null, state: currentState, isPaused: false, pauseReason: null, nextSyncTime: null });
      return;
    }
    const se = syncEngine as unknown as { getCurrentInterval: () => number | null; isPaused: () => boolean; getPauseReason?: () => string | null; getNextSyncTime?: () => Date | null };
    sendJSON(res, 200, {
      currentInterval: se.getCurrentInterval(),
      state: currentState,
      isPaused: se.isPaused(),
      pauseReason: se.getPauseReason?.() ?? null,
      nextSyncTime: se.getNextSyncTime?.()?.toISOString() ?? null
    });
  } catch (error) {
    sendError(res, 500, error instanceof Error ? error.message : 'Failed to get sync interval');
  }
}

async function handleAnalysis(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const urlParams = new URL(req.url!, `http://${req.headers.host}`).searchParams;
  const full = urlParams.get('full') === 'true';
  const category = urlParams.get('category') || undefined;
  try {
    const analysis = await analyzeDisk({ full, category, verbose: false });
    sendJSON(res, 200, { success: true, analysis });
  } catch (error) {
    sendError(res, 500, error instanceof Error ? error.message : 'Failed to analyze disk');
  }
}

async function handleKillProcess(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  try {
    const raw = await parseBody(req);
    const parsed = parseBodyWithSchema(res, raw, killProcessBodySchema);
    if (parsed === null) return;
    const pid = parsed.pid;
    const { findCursorRenderers } = await import('../actions/kill-cursor.js');
    const allowedProcesses = await findCursorRenderers(-1);
    const allowedPids = new Set(allowedProcesses.map(p => p.pid));
    if (!allowedPids.has(String(pid))) {
      sendError(res, 403, 'Only Cursor Helper (Renderer) processes can be killed via this endpoint');
      return;
    }
    const { execa } = await import('execa');
    try {
      await execa('kill', ['-9', String(pid)]);
      sendJSON(res, 200, { success: true, message: `Process ${pid} killed` });
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      if (errorMsg.includes('No such process')) {
        sendJSON(res, 200, { success: true, message: `Process ${pid} was already terminated` });
      } else {
        throw error;
      }
    }
  } catch (error) {
    sendError(res, 500, error instanceof Error ? error.message : 'Failed to kill process');
  }
}

async function handleFixRenderers(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  try {
    const raw = await parseBody(req);
    const parsed = parseBodyWithSchema(res, raw, fixRenderersBodySchema);
    if (parsed === null) return;
    const beforeMetrics = await enhancedSnapshot();
    const threshold = parsed.threshold;
    const { execa } = await import('execa');
    let allRenderers: { pid: string; cpu: number; name: string }[] = [];
    let processesBefore: { pid: string; cpu: number; name: string }[] = [];
    try {
      const { stdout: allStdout } = await execa('bash', ['-lc', `ps -A -o pid=,%cpu=,comm= | awk '$3 ~ /Cursor Helper \\(Renderer\\)/ {print $1, $2, $3}'`]);
      allRenderers = allStdout.trim().split('\n').filter(Boolean).map(line => {
        const parts = line.trim().split(/\s+/);
        return { pid: parts[0], cpu: parseFloat(parts[1]) || 0, name: parts.slice(2).join(' ') };
      });
      const { stdout } = await execa('bash', ['-lc', `ps -A -o pid=,%cpu=,comm= | awk '$3 ~ /Cursor Helper \\(Renderer\\)/ && $2 > ${threshold} {print $1, $2, $3}'`]);
      processesBefore = stdout.trim().split('\n').filter(Boolean).map(line => {
        const parts = line.trim().split(/\s+/);
        return { pid: parts[0], cpu: parseFloat(parts[1]) || 0, name: parts.slice(2).join(' ') };
      });
    } catch {
      // ignore
    }
    const killed = await killCursorRenderers({ threshold, verbose: false });
    await new Promise(r => setTimeout(r, 1000));
    const afterMetrics = await enhancedSnapshot();
    const memDelta = beforeMetrics.memUsedGB - afterMetrics.memUsedGB;
    const swapDelta = beforeMetrics.swapUsedGB - afterMetrics.swapUsedGB;
    let message = '';
    if (killed.length === 0) {
      if (allRenderers.length === 0) message = 'No Cursor renderer processes found';
      else message = `Found ${allRenderers.length} renderer process${allRenderers.length > 1 ? 'es' : ''}, but none above ${threshold}% CPU threshold (highest: ${Math.max(...allRenderers.map(p => p.cpu)).toFixed(1)}%)`;
    } else {
      message = `Killed ${killed.length} renderer process${killed.length > 1 ? 'es' : ''} (PIDs: ${killed.map(p => p.pid).join(', ')})`;
      if (memDelta > 0 || swapDelta > 0) {
        const parts = [];
        if (memDelta > 0) parts.push(`${memDelta.toFixed(2)} GB RAM freed`);
        if (swapDelta > 0) parts.push(`${swapDelta.toFixed(2)} GB swap freed`);
        message += ` • ${parts.join(', ')}`;
      } else message += ' • Memory may take a moment to update';
    }
    sendJSON(res, 200, {
      success: true, killed: killed.length, processes: killed, processesBefore: processesBefore.length, threshold,
      memoryDelta: { before: { memUsedGB: beforeMetrics.memUsedGB, swapUsedGB: beforeMetrics.swapUsedGB }, after: { memUsedGB: afterMetrics.memUsedGB, swapUsedGB: afterMetrics.swapUsedGB }, memFreedGB: memDelta > 0 ? memDelta : 0, swapFreedGB: swapDelta > 0 ? swapDelta : 0 },
      message
    });
  } catch (error) {
    sendError(res, 500, error instanceof Error ? error.message : 'Failed to kill renderers');
  }
}

async function handleFixVisuals(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  try {
    const raw = await parseBody(req);
    const parsed = parseBodyWithSchema(res, raw, fixVisualsBodySchema);
    if (parsed === null) return;
    await setVisuals(parsed.reduce, { verbose: false });
    sendJSON(res, 200, { success: true, visuals: await getVisuals() });
  } catch (error) {
    sendError(res, 500, error instanceof Error ? error.message : 'Failed to set visuals');
  }
}

async function handleFixDns(_req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  try {
    await flushDNS({ verbose: false });
    sendJSON(res, 200, { success: true, message: 'DNS cache flushed' });
  } catch (error) {
    sendError(res, 500, error instanceof Error ? error.message : 'Failed to flush DNS');
  }
}

async function handleFixCaches(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  try {
    await parseBody(req);
    const beforeMetrics = await enhancedSnapshot();
    const result = await cleanCaches({ yes: true, verbose: false });
    await new Promise(r => setTimeout(r, 1000));
    const afterMetrics = await enhancedSnapshot();
    const memDelta = beforeMetrics.memUsedGB - afterMetrics.memUsedGB;
    const swapDelta = beforeMetrics.swapUsedGB - afterMetrics.swapUsedGB;
    let message = '';
    if (result.cleaned.length === 0) message = 'No cache directories found to clean (they may already be empty)';
    else if (result.totalSize === 0) message = `Found ${result.cleaned.length} cache directories, but all were empty (already cleaned)`;
    else message = `Cleaned ${result.cleaned.length} cache directories, freed ${formatBytes(result.totalSize)}`;
    sendJSON(res, 200, {
      success: true, cleaned: result.cleaned.length, totalSize: result.totalSize, totalSizeFormatted: formatBytes(result.totalSize), paths: result.cleaned,
      memoryDelta: { before: { memUsedGB: beforeMetrics.memUsedGB, swapUsedGB: beforeMetrics.swapUsedGB }, after: { memUsedGB: afterMetrics.memUsedGB, swapUsedGB: afterMetrics.swapUsedGB }, memFreedGB: memDelta > 0 ? memDelta : 0, swapFreedGB: swapDelta > 0 ? swapDelta : 0 },
      message
    });
  } catch (error) {
    sendError(res, 500, error instanceof Error ? error.message : 'Failed to clean caches');
  }
}

async function handleFixDisk(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  try {
    const raw = await parseBody(req);
    const parsed = parseBodyWithSchema(res, raw, fixDiskBodySchema);
    if (parsed === null) return;
    const results = await optimizeDisk({ yes: true, verbose: false, includeRisky: parsed.includeRisky });
    const totalFreed = results.reduce((sum, r) => sum + r.sizeFreed, 0);
    sendJSON(res, 200, { success: true, results, totalFreed });
  } catch (error) {
    sendError(res, 500, error instanceof Error ? error.message : 'Failed to optimize disk');
  }
}

async function handleFixSpotlight(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  try {
    const raw = await parseBody(req);
    const parsed = parseBodyWithSchema(res, raw, fixSpotlightBodySchema);
    if (parsed === null) return;
    await spotlight(parsed.state, parsed.path, { verbose: false });
    sendJSON(res, 200, { success: true, state: parsed.state, path: parsed.path });
  } catch (error) {
    sendError(res, 500, error instanceof Error ? error.message : 'Failed to control Spotlight');
  }
}

async function handleProfile(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  try {
    const url = req.url?.split('?')[0] ?? '';
    const profileName = url.split('/').pop();
    if (profileName === 'coding') {
      await setVisuals(true, { verbose: false });
      const killed = await killCursorRenderers({ threshold: 150, verbose: false });
      sendJSON(res, 200, { success: true, profile: 'coding', killed: killed.length, visuals: await getVisuals() });
    } else if (profileName === 'normal') {
      await setVisuals(false, { verbose: false });
      sendJSON(res, 200, { success: true, profile: 'normal', visuals: await getVisuals() });
    } else {
      sendError(res, 400, `Unknown profile: ${profileName}. Available: coding, normal`);
    }
  } catch (error) {
    sendError(res, 500, error instanceof Error ? error.message : 'Failed to apply profile');
  }
}

async function handleActionRun(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  try {
    const raw = await parseBody(req);
    const parsed = parseBodyWithSchema(res, raw, actionRunBodySchema);
    if (parsed === null) return;
    const { action, parameters, dryRun } = parsed;
    const stateMachine = getStateMachine();
    const currentState = stateMachine.getCurrentState();
    const metrics = await enhancedSnapshot();
    const snap = await createSnapshot(currentState, metrics);
    if (dryRun) {
      sendJSON(res, 200, { success: true, snapshotId: snap.id, result: { message: 'Dry run - action not executed', action, parameters }, rollbackAvailable: true });
      return;
    }
    const params = parameters;
    let result: Record<string, unknown>;
    switch (action) {
      case 'renderers': {
        const threshold = (params.threshold as number) ?? 50;
        const killed = await killCursorRenderers({ threshold, verbose: false });
        result = { success: true, killed: killed.length, processes: killed, threshold };
        break;
      }
      case 'visuals': {
        const reduce = params.reduce !== false;
        await setVisuals(reduce, { verbose: false });
        result = { success: true, visuals: await getVisuals() };
        break;
      }
      case 'dns':
        await flushDNS({ verbose: false });
        result = { success: true, message: 'DNS cache flushed' };
        break;
      case 'caches': {
        const cacheResult = await cleanCaches({ yes: true, verbose: false });
        result = { success: true, cleaned: cacheResult.cleaned.length, totalSize: cacheResult.totalSize, paths: cacheResult.cleaned };
        break;
      }
      case 'disk': {
        const diskResults = await optimizeDisk({ yes: true, verbose: false, includeRisky: params.includeRisky === true });
        result = { success: true, results: diskResults, totalFreed: diskResults.reduce((s: number, r: { sizeFreed: number }) => s + r.sizeFreed, 0) };
        break;
      }
      case 'spotlight':
        if (!params.state || !params.path) {
          sendError(res, 400, 'spotlight action requires state and path');
          return;
        }
        await spotlight(params.state as 'on' | 'off', params.path as string, { verbose: false });
        result = { success: true, state: params.state, path: params.path };
        break;
      case 'profile': {
        const profileName = params.profile === 'normal' ? 'normal' : 'coding';
        if (profileName === 'coding') {
          await setVisuals(true, { verbose: false });
          const killed = await killCursorRenderers({ threshold: 150, verbose: false });
          result = { success: true, profile: 'coding', killed: killed.length, visuals: await getVisuals() };
        } else {
          await setVisuals(false, { verbose: false });
          result = { success: true, profile: 'normal', visuals: await getVisuals() };
        }
        break;
      }
      default:
        sendError(res, 400, `Unknown action: ${action}. Available: renderers, visuals, dns, caches, disk, spotlight, profile`);
        return;
    }
    sendJSON(res, 200, { success: true, snapshotId: snap.id, result, rollbackAvailable: true });
  } catch (error) {
    sendError(res, 500, error instanceof Error ? error.message : 'Failed to run action');
  }
}

async function handleHome(_req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const s = await snapshot();
  const health = getHealthStatus(s);
  let diskAnalysis: Awaited<ReturnType<typeof analyzeDisk>> | null = null;
  if (s.diskUsage && s.diskUsage.percent > 85) {
    try {
      diskAnalysis = await analyzeDisk({ full: false, verbose: false });
    } catch {
      // ignore
    }
  }
  const html = generateHTML(s, health, diskAnalysis);
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(html);
}

// Register routes (order: more specific first)
export function registerAllRoutes(): void {
  registerRoute({ method: 'GET', path: '/api/state/history', handler: handleStateHistory });
  registerRoute({ method: 'GET', path: '/api/state', handler: handleState });
  registerRoute({ method: 'GET', path: '/api/sync/interval', handler: handleSyncInterval });
  registerRoute({ method: 'GET', path: '/api/status', handler: handleStatus });
  registerRoute({ method: 'GET', path: '/status.json', handler: handleStatus });
  registerRoute({ method: 'GET', path: '/api/health', handler: handleHealth });
  registerRoute({ method: 'GET', path: '/health', handler: handleHealth });
  registerRoute({ method: 'GET', path: '/api/analysis', handler: handleAnalysis });
  registerRoute({ method: 'POST', path: '/api/kill-process', handler: handleKillProcess });
  registerRoute({ method: 'POST', path: '/api/fix/renderers', handler: handleFixRenderers });
  registerRoute({ method: 'POST', path: '/api/fix/visuals', handler: handleFixVisuals });
  registerRoute({ method: 'POST', path: '/api/fix/dns', handler: handleFixDns });
  registerRoute({ method: 'POST', path: '/api/fix/caches', handler: handleFixCaches });
  registerRoute({ method: 'POST', path: '/api/fix/disk', handler: handleFixDisk });
  registerRoute({ method: 'POST', path: '/api/fix/spotlight', handler: handleFixSpotlight });
  registerRoute({ method: 'POST', path: '/api/profile/', handler: handleProfile, prefix: true });
  registerRoute({ method: 'POST', path: '/api/action/run', handler: handleActionRun });
  registerRoute({ method: 'GET', path: '/', handler: handleHome });
  registerRoute({ method: 'GET', path: '', handler: handleHome });
}
