import type http from 'node:http';

export type Handler = (req: http.IncomingMessage, res: http.ServerResponse) => Promise<void> | void;

export interface Route {
  method: string;
  path: string;
  /** If true, match when url starts with path (for /api/profile/). */
  prefix?: boolean;
  handler: Handler;
}

const routes: Route[] = [];

export function registerRoute(route: Route): void {
  routes.push(route);
}

/**
 * Returns the first matching handler for (method, url). More specific paths should be registered first
 * (e.g. /api/state/history before /api/state).
 */
export function getHandler(method: string, url: string): Handler | null {
  for (const r of routes) {
    if (r.method !== method) continue;
    if (r.prefix) {
      if (url.startsWith(r.path)) return r.handler;
    } else {
      if (url === r.path) return r.handler;
    }
  }
  return null;
}
