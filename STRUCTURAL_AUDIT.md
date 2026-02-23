# mac-ops: Full Structural Audit

**Scope:** Repository structure, execution flow, metrics, safety, cloud/sync, testing, security, performance, dead/incomplete code, readiness. Based only on code present; no guessing.

---

## 1. Repository Structure

### 1.1 Directory Tree (source and config only)

```
mac-ops/
├── ARCHITECTURE.md
├── README.md
├── SYSTEM_BREAKDOWN.md
├── MISSING_METRICS_ANALYSIS.md
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── inngest/
│   ├── serve.ts
│   └── functions/
│       ├── retry-sync.ts
│       └── sync-metadata.ts
├── frontend/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── analysis/page.tsx
│   │   ├── state/page.tsx
│   │   └── api/
│   │       ├── state/history/route.ts
│   │       └── sync/interval/route.ts
│   ├── components/          # StatusCard, HealthStatus, ActionsPanel, etc.
│   ├── lib/
│   │   ├── api.ts           # All API calls use API_BASE_URL (default 3030)
│   │   └── types.ts
│   └── package.json, tsconfig.json, next-env.d.ts
└── src/
    ├── index.ts             # CLI entry (commander)
    ├── server.ts            # HTTP server entry; registers routes, getHandler dispatch
    ├── metrics.ts           # snapshot(), enhancedSnapshot(), getHealthStatus()
    ├── metrics.test.ts
    ├── actions/
    │   ├── analyze-disk.ts
    │   ├── clean-caches.ts
    │   ├── flush-dns.ts
    │   ├── kill-cursor.ts
    │   ├── optimize-disk.ts
    │   ├── reduce-visuals.ts
    │   └── spotlight.ts
    ├── cloud/
    │   ├── client.ts        # CloudClient (Neon + Upstash + Inngest)
    │   ├── inngest-client.ts
    │   ├── neon-client.ts
    │   ├── types.ts
    │   └── upstash-client.ts
    ├── core/
    │   ├── build-detector.ts   # setInterval 30s; startMonitoring() never called
    │   ├── disk-tracker.ts    # setInterval 5min; startMonitoring() never called
    │   ├── process-monitor.ts  # setInterval 30s; startMonitoring() never called
    │   ├── safety.ts          # createSnapshot, rollbackToSnapshot (rollback is stub)
    │   ├── state-machine.ts    # getStateStore, getHistoryStore; evaluateState() returns currentState only
    │   ├── sync-engine.ts      # createSyncEngine() never called → getSyncEngine() always null
    │   ├── thresholds.ts      # evaluateThresholds, determineState
    │   ├── thresholds.test.ts
    │   ├── types.ts
    │   └── (process-monitor, build-detector, disk-tracker)
    ├── server/
    │   ├── html.ts            # generateHTML for legacy dashboard
    │   ├── router.ts          # registerRoute, getHandler(method, url)
    │   ├── routes.ts          # All HTTP handlers; registerAllRoutes()
    │   ├── schemas.ts         # Zod schemas for body validation
    │   └── utils.ts           # parseBody (64KB limit), sendJSON, sendError
    ├── storage/
    │   ├── history-store.ts   # File-based state-history.json
    │   ├── neon-store.ts      # NeonStore; requires setNeonClient (cloud)
    │   ├── snapshot-store.ts  # File-based snapshots in ~/.mac-ops/snapshots
    │   └── state-store.ts     # File-based current-state.json
    └── utils/
        ├── format-bytes.ts
        ├── git-detector.ts
        ├── path-validation.ts
        ├── path-validation.test.ts
        └── system-critical.ts
```

### 1.2 Separation: CLI vs HTTP vs Frontend

- **CLI:** `src/index.ts` only. Imports actions, metrics, state-machine, safety, storage; no dependency on `server/`.
- **HTTP server:** `src/server.ts` + `src/server/*`. Imports router and routes; routes import actions, metrics, state-machine, safety, utils. No import from `index.ts`.
- **Frontend:** `frontend/` Next.js app. `lib/api.ts` uses single `API_BASE_URL` (default `http://localhost:3030`). All requests go to backend; Next.js API routes under `app/api/` are **not** used when `NEXT_PUBLIC_API_URL` is 3030 (only state/history and sync/interval exist there and duplicate backend).

**Separation:** Clear. CLI and server share actions and core; no circular dependency between index ↔ server.

### 1.3 Circular Dependencies

- **core/types.ts** → metrics.js (type), state-machine.js (type)
- **core/state-machine.ts** → metrics (type), storage (state-store, history-store)
- **storage/state-store.ts** → core/types, core/state-machine (types only)
- **metrics.ts** → core/process-monitor, build-detector, disk-tracker

No cycle observed: types and singletons form a DAG. Sync-engine imports cloud/client; cloud/types imports state-machine (type). No loop.

---

## 2. Execution Flow

### 2.1 CLI → action modules

- **index.ts** uses Commander; subcommands (e.g. `fix renderers`, `fix visuals`) call the same action functions as the server: `killCursorRenderers`, `setVisuals`, `flushDNS`, `cleanCaches`, `optimizeDisk`, `spotlight`, etc.
- Flow: `program.parse()` → command handler → `await killCursorRenderers(...)` (etc.). No indirection; direct calls into `src/actions/*`.

### 2.2 HTTP routes → actions

- **server.ts:** `createServer` → on request: CORS, OPTIONS, then `getHandler(method, url)` → `handler(req, res)`.
- **server/routes.ts:** Each handler uses `parseBody` (and Zod schemas where defined), then calls the same action modules (e.g. `killCursorRenderers`, `setVisuals`, `cleanCaches`). No separate “service” layer; handlers call actions directly.

### 2.3 State-machine wiring

- **Creation:** `getStateMachine()` in state-machine.ts returns a singleton. It uses `getStateStore()` and `getHistoryStore()` (file-based under `STATE_DIR`).
- **Persistence:** On `transitionTo()`, state is saved to `current-state.json` and transition appended via history-store. **But `transitionTo()` is never called** from index or server. Only the CLI calls `determineState(metrics, currentState)` for display; it does not call `stateMachine.transitionTo(evaluatedState, ...)`.
- **evaluateState(metrics):** Implemented as `return currentState` (no threshold logic). Threshold logic lives in `thresholds.determineState()` but is not connected to the state machine’s transition or persistence.
- **Result:** State is loaded from disk and never updated by metrics. State machine is “persistent” but static unless something else (e.g. a future background job) calls `transitionTo`.

### 2.4 What persists across runs

- **State:** `~/.mac-ops/state/current-state.json` (state, stateStartTime, lastTransition). Loaded on first `getStateMachine()`; not updated by current code paths.
- **History:** `~/.mac-ops/state/state-history.json`. Appended only when `transitionTo()` runs (which it doesn’t in current flows).
- **Snapshots:** `~/.mac-ops/snapshots/` (or `SNAPSHOT_DIR`). Written by `createSnapshot()` before action/run and by CLI rollback flow; snapshot-store has max count (MAX_SNAPSHOTS).
- **Cloud:** Neon/Upstash/Inngest not wired (see below); no cloud persistence in use.

---

## 3. Metrics Collection

### 3.1 Data sources

- **CPU:** `systeminformation.currentLoad()` (and `si` in metrics.ts).
- **Memory:** Prefer `vm_stat` + `sysctl` (execa); fallback `si.mem()`.
- **WindowServer:** `ps -A -o %cpu,comm | grep WindowServer` (execa).
- **Disk:** `df -k /` parsed in process; also `systeminformation.fsSize()` in disk-tracker.
- **Runaway process:** process-monitor’s `detectRunawayProcess()` (ps-based); **process monitor’s `startMonitoring()` is never called**, so history-based duration is never updated.
- **Build state / disk growth:** build-detector and disk-tracker expose `getBuildState()`, `getGrowthRate()`; **`startMonitoring()` is never called**, so cache/history arrays stay empty → growth rate 0, build state default.

### 3.2 Sampling frequency

- **No server-side polling.** Metrics are taken on demand: each `/api/status`, `/api/state`, or CLI `status` / `state` call runs `snapshot()` or `enhancedSnapshot()`.
- **Frontend:** Refreshes (e.g. status every 5s) drive repeated requests; no server timer.

### 3.3 Snapshot-only vs persistent

- **Metrics:** Snapshot-only. No trend tables or time-series DB; each call is independent.
- **State/history:** Intended to be persistent (file); in practice history is never written because `transitionTo()` is never invoked.

---

## 4. Safety Layer

### 4.1 Snapshot mechanism

- **createSnapshot(state, metrics):** In safety.ts; uses snapshot-store to generate ID and save JSON to disk. Called from server before running action in `/api/action/run` (and from CLI in relevant flows). Snapshot includes state, metrics, and current action logs.

### 4.2 Rollback logic

- **rollbackToSnapshot(snapshotId):** In safety.ts. Loads snapshot from store then:
  - Comment: “Rollback logic would go here… Restore system state from snapshot, Revert any actions…”
  - **Actual code:** Only `console.log(`Rolling back to snapshot ${snapshotId}...`)`. No system restore, no revert. **Stub only.**

### 4.3 Validation layers

- **Path (Spotlight):** `resolvePathUnderHome()` in utils/path-validation.ts; used in spotlight action so target path is under `os.homedir()`.
- **Request bodies:** Zod in server/schemas.ts for kill-process, fix/renderers, fix/visuals, fix/disk, fix/spotlight, action/run. Handlers use `parseBodyWithSchema`; 400 on failure.

### 4.4 Privileged execution

- **flush-dns:** Uses `sudo dscacheutil -flushcache` and `killall -HUP mDNSResponder` (execa). Requires admin.
- **kill (renderers):** `kill -9` via execa; server restricts to PIDs from `findCursorRenderers(-1)` only.
- **Spotlight:** `mdutil`; path constrained to under home.
- **Caches/disk:** File deletes under user dirs; no sudo in these actions.

---

## 5. Cloud / Sync

### 5.1 Active cloud modules

- **None.** `createSyncEngine(stateMachine, config)` is **never called** anywhere. `getSyncEngine()` always returns `null`. So sync-engine’s interval and cloud client are never started.

### 5.2 Env vars required by code

- **sync-engine.ts / cloud/client.ts:** `neonConnectionString`, `upstashQueueUrl`, `upstashQueueToken`, `inngestEventKey`, `inngestBaseUrl`, `deviceId`, etc. Used only when constructing CloudClient and SyncEngine; no code path constructs them.
- **neon-store.ts:** `getNeonStore().getStateHistory()` throws if Neon client not set. Frontend Next.js route `app/api/state/history/route.ts` imports and uses `getNeonStore()`; when frontend uses API at 3030, that Next route is not hit. If something did call the Next route without Neon configured, it would throw.

### 5.3 Wiring

- **Backend:** Serves `/api/state`, `/api/state/history`, `/api/sync/interval` from local state-store and history-store; never touches Neon or sync-engine.
- **Sync engine:** Not instantiated; no env-based bootstrap found. Cloud is present in code but **not wired into runtime**.

---

## 6. Testing

### 6.1 Test files (project-owned)

- `src/core/thresholds.test.ts` – evaluateThresholds, determineState (mock snapshot).
- `src/utils/path-validation.test.ts` – resolvePathUnderHome (inside home, reject /etc, etc.).
- `src/metrics.test.ts` – getHealthStatus (good/warning/critical for CPU, WindowServer, swap, disk).

### 6.2 Framework and config

- **Vitest.** `vitest.config.ts`: node env, include `src/**/*.test.ts`, coverage with v8. Tests excluded from main tsconfig build.

### 6.3 Coverage surface

- **Covered:** Threshold evaluation, path validation, health status from snapshot. No integration tests. No tests for server routes, actions, state-machine, safety rollback, or storage.

### 6.4 Untested critical paths

- All HTTP handlers (auth, body parsing, dispatch, errors).
- All actions (kill-cursor, flush-dns, spotlight, clean-caches, optimize-disk, reduce-visuals, analyze-disk).
- State machine (transitionTo, persistence, history).
- Safety (createSnapshot, snapshot-store, rollback stub).
- Metrics (snapshot, enhancedSnapshot, getMemoryStats, getDiskStats).
- Router and route registration.

---

## 7. Security

### 7.1 Process kill

- **Endpoint:** POST `/api/kill-process` with body `{ pid }`. Handler allows only PIDs in `findCursorRenderers(-1)`. **Not arbitrary PIDs.** 403 if PID not in that set.

### 7.2 File system writes

- **Snapshot store:** Writes under `SNAPSHOT_DIR` (default `~/.mac-ops/snapshots`).
- **State / history store:** Under `STATE_DIR` (default `~/.mac-ops/state`).
- **Spotlight:** Target path validated with `resolvePathUnderHome()` (must be under `os.homedir()`).
- **Caches / disk:** Deletion under known cache dirs (e.g. under home, Xcode, npm); no user-supplied arbitrary path for delete.

### 7.3 Body size

- **parseBody** in server/utils.ts: accumulates length; if `size > MAX_BODY_SIZE_BYTES` (64*1024), destroys request and rejects. **64KB limit enforced.**

### 7.4 CORS

- **server.ts:** If `NODE_ENV === 'production'`, only origins in `ALLOWED_ORIGINS` (default `http://localhost:3000`, `http://127.0.0.1:3000`) get `Access-Control-Allow-Origin`; otherwise `*`. OPTIONS handled.

### 7.5 Input validation

- **Zod:** Used for JSON bodies of kill-process, fix/renderers, fix/visuals, fix/disk, fix/spotlight, action/run. 400 and message on validation failure.

---

## 8. Performance

### 8.1 Background polling

- **process-monitor, build-detector, disk-tracker:** Each has a `setInterval` in `startMonitoring()`. **`startMonitoring()` is never called** in the codebase. So no background polling runs.

### 8.2 Unbounded memory

- **safety.ts:** In-memory `actionLogs` array; trimmed to last 1000 entries when appending. Bounded.
- **build-detector / disk-tracker:** History arrays trimmed by time window in `updateBuildState()` / `recordSnapshot()`; only used if monitoring were started. So no unbounded growth in current use.

### 8.3 Blocking / sync calls

- **Metrics:** `snapshot()` and `enhancedSnapshot()` are async (execa, si, fs). No sync file I/O in hot path.
- **State load:** state-store load is async (fs.readFile). State machine init runs an async IIFE that loads state; no await at module load, so first read may still be in progress when first request uses state.

### 8.4 CPU hotspots

- **enhancedSnapshot():** Runs snapshot() plus process-monitor.detectRunawayProcess(), build-detector.getBuildState(), disk-tracker.getGrowthRate(), findUncommittedRepos(). Multiple subprocesses and syscalls per call. No caching. Repeated dashboard polling will cause repeated full collection.

---

## 9. Dead / Incomplete Code

### 9.1 Stub or placeholder

- **safety.rollbackToSnapshot():** Only logs; no restore or revert.
- **state-machine.evaluateState(metrics):** Returns `currentState`; no threshold evaluation (that lives in thresholds.ts and is not called from state machine).

### 9.2 Unused or unreachable

- **createSyncEngine():** Never called; sync engine never created.
- **process-monitor / build-detector / disk-tracker startMonitoring():** Never called; intervals never start.
- **Frontend Next.js API routes** (`app/api/state/history`, `app/api/sync/interval`): Use backend src and (for history) NeonStore. With `NEXT_PUBLIC_API_URL=3030`, frontend calls backend; these routes are unused. If used without Neon, state/history would throw.

### 9.3 Missing backend endpoints (frontend calls them)

- **GET /api/metrics:** Referenced in frontend `getMetrics()`. **Not implemented on backend.** → 404 when dashboard or state page calls it.
- **POST /api/snapshot/rollback:** Referenced in frontend `rollbackSnapshot()`. **Not implemented on backend.** → 404 when user tries rollback from UI.

### 9.4 Partial implementations

- **State machine:** Persistence and transition logic exist but no caller ever calls `transitionTo()`, so state never evolves from metrics.
- **Cloud/sync:** Full client and sync-engine implementation; zero wiring (no createSyncEngine, no env bootstrap).

---

## 10. Readiness Level

- **Prototype:** Partially (cloud, rollback, state auto-update are stubs or unwired).
- **Developer tool:** Yes. CLI and server work for local fixes and status; path and kill restrictions and body/CORS/validation are in place.
- **Hardened local utility:** Partially. Security and validation are improved; rollback and state evolution are not; frontend has two 404s.
- **Production-grade:** No. Missing: rollback implementation, state-machine driven by thresholds, optional cloud wiring, GET /api/metrics and POST /api/snapshot/rollback (or frontend adjusted), and broader tests.

---

## Output Summary

### File tree

See **§1.1** for the source/config tree.

### Critical risks

1. **Rollback is a stub:** UI and CLI can suggest rollback; no actual restore. Users may believe state was reverted when it was not.
2. **GET /api/metrics and POST /api/snapshot/rollback missing:** Frontend calls both; backend returns 404. State page and any “rollback” button will fail or throw.
3. **State never updates from metrics:** Persisted state and history do not reflect threshold evaluation; state machine is effectively static.

### Architecture weaknesses

1. **State machine and thresholds disconnected:** `evaluateState()` is a no-op; `transitionTo()` is never called; history never written by app logic.
2. **Sync/cloud never started:** createSyncEngine never called; cloud code is dead in production.
3. **Enhanced metrics partially inert:** Build/disk growth and process history depend on `startMonitoring()`; without it, growth rate and build state are default/zero.
4. **Dual API surface:** Next.js API routes duplicate backend and depend on backend src; with default config they are unused and can confuse.

### Strengths

1. **Clear separation:** CLI and server share one action layer; no circular deps; router keeps server.ts small.
2. **Kill restricted:** Only Cursor renderer PIDs; allowlist from `findCursorRenderers(-1)`.
3. **Path validation:** Spotlight and path util keep writes under home.
4. **Body and CORS:** 64KB body limit; CORS restrictable in production; Zod on key POST bodies.
5. **Persistence design:** State and history stores are file-based and simple; snapshot store bounded by MAX_SNAPSHOTS.
6. **Tests:** Thresholds, path validation, and health status have unit tests and pass.

### What is actually solid

- CLI and HTTP dispatch to the same actions; router and handlers; request validation and body limit; CORS; kill PID allowlist; path-under-home; snapshot creation and storage; health and threshold logic (in isolation); file-based state/history/snapshot stores (for what they’re used for).

### What is fragile

- State machine (never driven by metrics); rollback (stub); frontend depending on /api/metrics and /api/snapshot/rollback (missing); Next.js API routes that import backend and Neon; enhanced metrics that assume monitoring is started (it isn’t).

### What is missing

- Backend routes: GET /api/metrics, POST /api/snapshot/rollback (or remove from frontend).
- Any caller of `stateMachine.transitionTo()` (and wiring `evaluateState` to thresholds).
- Any caller of `createSyncEngine()` and env-based cloud bootstrap (or removal of dead cloud code).
- Any caller of `startMonitoring()` for process-monitor, build-detector, disk-tracker (or document that growth/build/runaway duration are best-effort without it).
- Real rollback implementation (restore from snapshot or clear “rollback” from UX).
- Integration tests for server and actions; tests for state machine and safety.

---

*Audit based solely on code in the repository; no assumptions beyond what is present.*
