# Infrastructure Baseline — Ground Truth

**Captured:** 2026-02-13 (single snapshot + one build run).  
**Rule:** No guessing. Only what was run and observed.

---

## 1. Hardware Layer (Ground Truth)

**Source:** `system_profiler SPHardwareDataType` + `SPDisplaysDataType`

| Field | Value |
|-------|--------|
| **Model Name** | MacBook Pro |
| **Model Identifier** | MacBookPro18,1 |
| **Chip** | Apple M1 Pro |
| **Total Cores** | 10 (8 performance, 2 efficiency) |
| **Memory** | 16 GB |
| **GPU Cores** | 16 (Apple M1 Pro, Metal 4) |
| **Number of Displays** | 3 |

**Displays (from SPDisplaysDataType):**

| Display | Resolution (native) | UI / scaled | Refresh |
|---------|--------------------|------------|--------|
| Color LCD (built-in) | 3456 × 2234 (Liquid Retina XDR) | Retina (main) | — |
| DELL U2723QE | 3840 × 2160 (4K UHD) | 1920 × 1080 @ 60.00 Hz | 60 Hz |
| PHL 271V8LB | 1920 × 1080 (FHD) | 1920 × 1080 @ 100.00 Hz | 100 Hz |

- Built-in: **Native** Retina; external DELL is **scaled** (4K panel, 1080p UI); PHL is **native** 1080p @ 100 Hz.

---

## 2. OS + Kernel Context

**Source:** `sw_vers` + `uname -a`

| Field | Value |
|-------|--------|
| **macOS version** | 26.2 (Build 25C56) |
| **Kernel** | Darwin 25.2.0 (xnu-12377.61.12~1) |
| **Architecture** | arm64 (T6000) |

---

## 3. Active Dev Environment Snapshot

**Source:** `top -l 1 -stats pid,command,cpu,mem` + `ps aux | grep -E "node|Cursor|chrome|WindowServer"` (single sample while working)

**System summary (top -l 1):**

- **Load Avg:** 3.53, 3.79, 8.59  
- **CPU:** 11.22% user, 11.1% sys, 77.75% idle  
- **PhysMem:** 15G used (2055M wired, 4008M compressor), 621M free  
- **VM:** 0 swapins, 0 swapouts  

**Top CPU (from same run):**

- **WindowServer (PID 459):** 29.0% CPU, 0.5% mem (77 MB) — highest in sample  
- **Cursor Helper (Renderer) (6563):** 27.5% CPU, 8.0% mem (~1.3 GB)  
- **Cursor Helper (GPU) (6558):** 10.6% CPU, 0.6% mem (~93 MB)  
- **Cursor Helper (Plugin) (6883):** 3.3% CPU, 2.0% mem (~342 MB)  

**Top memory (same snapshot):**

- Cursor Helper (Renderer) 6563: ~1.3 GB  
- Cursor Helper (Renderer) 11309: ~97 MB  
- Cursor main (6551): ~233 MB  
- Cursor Helper (6883): ~342 MB  
- WindowServer (459): ~525 MB (from full top output)  
- node (9108): ~422 MB  
- node (11302): ~323 MB  

**Node process count (from grep):** 10+ (concurrently, pnpm, next dev, dist/server.js, Cursor’s node helpers, etc.).  

**WindowServer under dev:** 29% CPU in this sample (3 displays; Cursor + browsers + apps active).

---

## 4. Disk + I/O Baseline

**Source:** `df -h` + `diskutil info /` + `diskutil info disk0`

**Root volume (/):**

| Field | Value |
|-------|--------|
| **Total (container)** | 994.7 GB |
| **Used (root snapshot)** | 16.3 GB (/) |
| **Data volume used** | 751 GiB (/System/Volumes/Data) — **85% capacity** |
| **Free (container)** | 150.6 GB |
| **Filesystem** | APFS |
| **Media** | APPLE SSD AP1024R (disk0), 1 TB |
| **Protocol** | Apple Fabric (internal SSD) |
| **Solid State** | Yes |
| **Trim** | Not reported by `diskutil info /` or `diskutil info disk0` for this stack (Apple Fabric). macOS typically enables Trim for internal SSDs; not verified in this run. |

**df -h (relevant):**

- `/`: 926Gi total, 15Gi used, 140Gi avail, 10% (root)  
- `/System/Volumes/Data`: 926Gi, 751Gi used, 140Gi avail, **85%**  

---

## 5. Dev Load Metrics (This Run Only)

**Scope:** One cold build, one warm build, one `tsc --noEmit`, and vm_stat before/after. No continuous sampling during a “heavy” multi-minute build.

| Metric | Value |
|--------|--------|
| **Cold build (pnpm run build = tsc -p .)** | 1.48 s wall (3.20s user, 228% CPU) |
| **Warm build (same)** | 1.41 s wall (3.26s user, 242% CPU) |
| **TypeScript check (tsc --noEmit)** | 1.31 s wall (2.90s user, 231% CPU) |

**Swap (vm_stat):**

- Before builds: Swapins 0, Swapouts 0  
- After builds: Swapins 0, Swapouts 0  
- **Conclusion:** No swap during this build run.

**Memory pressure / WindowServer during this build:** Not sampled. Build was short (~1.5 s); no mid-build top/vm_stat. For “does memory pressure spike?” and “does WindowServer spike?” under a heavy build, a separate run with sampling (e.g. top/vm_stat in a loop while running your normal heavy workload) is required.

**Hot reload:** Not measured (would require frontend dev server + file change + timing to next compile).

---

## 6. Display Layout Context

**Source:** SPDisplaysDataType + `ioreg` (AppleClamshellState)

| Field | Value |
|-------|--------|
| **Lid** | Open (AppleClamshellState = No) |
| **Monitors** | 3 (built-in + DELL U2723QE + PHL 271V8LB) |
| **4K / 5K** | One 4K (DELL 3840×2160); built-in 3456×2234; one 1080p (PHL) |
| **Scaled** | DELL: 4K panel, UI at 1920×1080 (scaled). PHL: native 1920×1080. Built-in: Retina (effective scaling as per system) |
| **Refresh** | DELL 60 Hz (UI), PHL 100 Hz (UI). Built-in not reported in output. |

WindowServer load in the snapshot (29% CPU) is consistent with driving three displays and the active app mix (Cursor, browsers, etc.), i.e. display pipeline and compositing, not necessarily CPU compute limit.

---

## Summary Table (Quick Reference)

| Bucket | Key facts |
|--------|-----------|
| **Hardware** | M1 Pro 10-core, 16 GB RAM, 16 GPU cores; 3 displays (built-in Retina, 4K DELL scaled 1080p@60, 1080p PHL@100) |
| **OS** | macOS 26.2, Darwin 25.2.0, arm64 |
| **Dev snapshot** | ~11% CPU idle, 15G RAM used, 0 swap; WindowServer 29%, Cursor renderer 27.5% CPU; 10+ node processes |
| **Disk** | 1 TB APFS SSD, Data 85% full, 140 GB free; Trim not reported |
| **Build (this run)** | Cold ~1.48 s, warm ~1.41 s, tsc --noEmit ~1.31 s; no swap |
| **Display** | Lid open, 3 monitors, 1×4K scaled, 1×1080p@100 Hz |

---

## What This Does *Not* Include (No Assumptions)

- **Trim:** Not confirmed; only “not reported” for this device.  
- **Heavy-build behavior:** No swap or WindowServer/memory spike data during a long/heavy build; only short tsc runs.  
- **Hot reload:** Not measured.  
- **Memory pressure graph:** Not captured; only vm_stat and top at one moment and after builds.

Use this as the baseline. For “under load” classification, bottleneck breakdown, headroom %, and upgrade tier, run your usual heavy build (and optionally hot reload) with sampling and add those results to this doc or a follow-up.
