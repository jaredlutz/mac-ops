# mac-ops System Breakdown & Current Capabilities

## 📊 Current System Status

### ✅ **FULLY OPERATIONAL** (Working Now)

#### 1. **Real-Time Monitoring Dashboard**
- **Location**: `frontend/app/page.tsx` + `src/server.ts`
- **Status**: ✅ Fully functional
- **Capabilities**:
  - Real-time CPU usage tracking (updates every 5 seconds)
  - Memory monitoring (used/total with swap detection)
  - WindowServer CPU monitoring (macOS-specific)
  - Disk usage tracking (if available)
  - Health status indicators (good/warning/critical)
  - Auto-refresh every 5 seconds
  - Color-coded status cards (green/yellow/red)

#### 2. **Metrics Collection System**
- **Location**: `src/metrics.ts`
- **Status**: ✅ Fully functional
- **What it tracks**:
  - CPU load percentage
  - Memory usage (GB)
  - Swap usage (GB)
  - WindowServer CPU (%)
  - Disk usage (used/total/percent)
- **API Endpoint**: `GET /api/status` or `/status.json`

#### 3. **Health Status Evaluation**
- **Location**: `src/metrics.ts` → `getHealthStatus()`
- **Status**: ✅ Fully functional
- **Thresholds**:
  - **Critical**: CPU > 90%, WindowServer > 50%, Swap > 2GB, Disk > 95%
  - **Warning**: CPU > 80%, WindowServer > 30%, Swap > 0.5GB, Disk > 85%
  - **Good**: Everything below warning thresholds

---

## 🎯 **Actions System** (All Fully Operational)

### 1. **Kill High-CPU Renderers** ✅
- **Location**: `src/actions/kill-cursor.ts`
- **API**: `POST /api/fix/renderers`
- **What it does**:
  - Scans for Cursor Helper (Renderer) processes
  - Finds processes with CPU usage above threshold (default: 180%)
  - Kills matching processes using `kill -9`
  - Returns list of killed processes
- **Use case**: When Cursor editor spawns runaway renderer processes consuming excessive CPU
- **Safety**: Only targets Cursor renderer processes, not system processes
- **CLI**: `macops fix renderers --threshold 180`

### 2. **Reduce Visual Effects** ✅
- **Location**: `src/actions/reduce-visuals.ts`
- **API**: `POST /api/fix/visuals`
- **What it does**:
  - Toggles macOS accessibility settings:
    - `reduceTransparency` (disables transparency effects)
    - `reduceMotion` (disables motion effects)
  - Uses `defaults write` to modify system preferences
  - Can be enabled (reduce) or disabled (normal)
- **Use case**: Improve performance by reducing macOS visual overhead
- **Impact**: Reduces GPU/CPU usage from visual effects
- **CLI**: `macops fix visuals`

### 3. **Flush DNS Cache** ✅
- **Location**: `src/actions/flush-dns.ts`
- **API**: `POST /api/fix/dns`
- **What it does**:
  - Flushes macOS DNS cache using `dscacheutil -flushcache`
  - Restarts mDNSResponder with `killall -HUP mDNSResponder`
  - Requires admin privileges (sudo)
- **Use case**: Fix DNS resolution issues, clear stale DNS entries
- **Safety**: Non-destructive, only clears cache
- **CLI**: `macops fix dns`

### 4. **Clean Caches** ✅
- **Location**: `src/actions/clean-caches.ts`
- **API**: `POST /api/fix/caches`
- **What it cleans**:
  - **Browser caches**: Chrome, Cursor, Safari, Firefox, Edge
    - Cache directories
    - Code Cache
    - GPU Cache
  - **Developer caches**: Xcode, VS Code
- **What it does**:
  - Scans for cache directories
  - Calculates total size
  - Removes cache directories
  - Recreates empty directories to prevent errors
- **Use case**: Free up disk space, clear stale cache data
- **Safety**: Only removes cache directories, not application data
- **CLI**: `macops fix caches --yes`

### 5. **Optimize Disk** ✅
- **Location**: `src/actions/optimize-disk.ts`
- **API**: `POST /api/fix/disk`
- **What it cleans**:
  - **System Logs**: Logs older than 30 days (`~/Library/Logs`, `/var/log`)
  - **Xcode DerivedData**: Build artifacts (`~/Library/Developer/Xcode/DerivedData`)
  - **npm Cache**: Node package cache (`~/.npm`)
  - **Homebrew Cache**: Package cache (via `brew cleanup`)
  - **Time Machine Snapshots**: Local snapshots (keeps most recent)
  - **Trash**: Empty trash (`~/.Trash`)
  - **iOS Backups**: Old backups (keeps most recent)
  - **Docker** (optional, requires `--include-risky`): System prune
- **What it does**:
  - Runs multiple cleanup operations in sequence
  - Calculates space freed for each operation
  - Returns detailed results
- **Use case**: Comprehensive disk space optimization
- **Safety**: Keeps most recent backups, requires confirmation
- **CLI**: `macops fix disk --yes` or `macops fix disk --yes --include-risky`

### 6. **Spotlight Control** ✅
- **Location**: `src/actions/spotlight.ts`
- **API**: `POST /api/fix/spotlight`
- **What it does**:
  - Enables/disables Spotlight indexing for a specific directory
  - Uses `mdutil -i on/off` to control indexing
  - Can optionally clear/rebuild index with `mdutil -E`
- **Use case**: 
  - Disable indexing for large code directories (saves CPU/disk I/O)
  - Enable indexing when needed for search
- **Safety**: Only affects specified directory, not system-wide
- **CLI**: `macops fix spotlight --state off --path ~/code`

---

## 🎨 **Profiles System** (Fully Operational)

### **Coding Profile** ✅
- **Location**: `src/server.ts` → `/api/profile/coding`
- **What it does**:
  1. Reduces visual effects (transparency + motion)
  2. Kills high-CPU renderers (threshold: 150%)
- **Use case**: Optimize system for development work
- **CLI**: `macops profile coding`

### **Normal Profile** ✅
- **Location**: `src/server.ts` → `/api/profile/normal`
- **What it does**:
  1. Restores normal visual effects
- **Use case**: Return to normal macOS appearance
- **CLI**: `macops profile normal`

---

## 📁 **Disk Analysis System** (Fully Operational)

- **Location**: `src/actions/analyze-disk.ts`
- **API**: `GET /api/analysis?full=true&category=...`
- **Frontend**: `frontend/app/analysis/page.tsx`
- **What it does**:
  - **Quick Scan**: Fast scan of large files/directories
  - **Full Scan**: Comprehensive filesystem analysis
  - **Categories**:
    - System, Caches, Logs, Applications
    - Developer (Xcode, npm, etc.)
    - Node/npm, Docker, Downloads
    - iOS Backups, Trash, Homebrew
    - Time Machine, User Files, Other
  - **Visualizations**: Pie charts, bar charts, category breakdown
- **CLI**: `macops analyze --full`

---

## 🏗️ **Newly Scaffolded (Not Yet Active)**

### **State Machine System** 🚧
- **Location**: `src/core/state-machine.ts`
- **Status**: ⚠️ Scaffolded, needs integration
- **What it will do**:
  - Track system state: NORMAL → WARNING → CRITICAL → RECOVERY
  - Evaluate thresholds and transition states
  - Store state history
- **Current status**: Code exists but not connected to main system

### **Enhanced Monitoring** 🚧
- **Location**: `src/core/process-monitor.ts`, `build-detector.ts`, `disk-tracker.ts`
- **Status**: ⚠️ Scaffolded, needs integration
- **What it will track**:
  - Runaway processes (CPU > 90% for 2+ minutes)
  - Build detection (xcodebuild, npm, make, etc.)
  - Disk growth rate (2GB/hr threshold)
  - Uncommitted git repos
- **Current status**: Code exists but not actively monitoring

### **Cloud Sync** 🚧
- **Location**: `src/cloud/*`, `inngest/*`
- **Status**: ⚠️ Scaffolded, needs configuration
- **What it will do**:
  - Sync metadata to Neon Postgres
  - Queue offline syncs via Upstash
  - Trigger workflows via Inngest
- **Current status**: Code exists but requires:
  - Database setup (Neon)
  - Queue setup (Upstash)
  - Inngest configuration
  - Environment variables

### **Safety System** 🚧
- **Location**: `src/core/safety.ts`
- **Status**: ⚠️ Scaffolded, needs integration
- **What it will do**:
  - Create pre-action snapshots
  - Enable rollback capability
  - Log all actions
- **Current status**: Code exists but not connected to actions

### **Sync Engine** 🚧
- **Location**: `src/core/sync-engine.ts`
- **Status**: ⚠️ Scaffolded, needs activation
- **What it will do**:
  - Adaptive sync intervals based on state
  - CPU backoff (pause if CPU > 95%)
  - Build-aware pausing
- **Current status**: Code exists but not started

---

## 🔌 **API Endpoints**

### **Currently Active** ✅

1. **GET `/api/status`** or `/status.json`
   - Returns: CPU, memory, disk, health status
   - Used by: Frontend dashboard

2. **GET `/api/analysis`**
   - Returns: Disk usage analysis
   - Used by: Disk analysis page

3. **POST `/api/fix/renderers`**
   - Kills high-CPU renderers
   - Used by: Actions panel

4. **POST `/api/fix/visuals`**
   - Toggles visual effects
   - Used by: Actions panel

5. **POST `/api/fix/dns`**
   - Flushes DNS cache
   - Used by: Actions panel

6. **POST `/api/fix/caches`**
   - Cleans application caches
   - Used by: Actions panel

7. **POST `/api/fix/disk`**
   - Optimizes disk space
   - Used by: Actions panel

8. **POST `/api/fix/spotlight`**
   - Controls Spotlight indexing
   - Used by: Actions panel

9. **POST `/api/profile/:name`**
   - Applies profiles (coding/normal)
   - Used by: Actions panel

### **Scaffolded (Not Active)** 🚧

10. **GET `/api/state`**
    - Would return: Current system state
    - Status: Code exists, needs integration

11. **GET `/api/state/history`**
    - Would return: State transition history
    - Status: Code exists, needs database setup

12. **GET `/api/metrics`**
    - Would return: Enhanced metrics
    - Status: Code exists, needs integration

13. **GET `/api/sync/interval`**
    - Would return: Sync interval info
    - Status: Code exists, needs sync engine activation

14. **POST `/api/action/run`**
    - Would execute: Actions with safety checks
    - Status: Code exists, needs integration

15. **POST `/api/snapshot/rollback`**
    - Would rollback: To previous snapshot
    - Status: Code exists, needs integration

---

## 🎯 **What Works Right Now**

### ✅ **Monitoring**
- Real-time CPU, memory, disk tracking
- Health status evaluation
- Auto-refresh dashboard
- Color-coded status indicators

### ✅ **Actions**
- Kill high-CPU renderers
- Reduce visual effects
- Flush DNS cache
- Clean caches
- Optimize disk space
- Control Spotlight indexing

### ✅ **Profiles**
- Coding profile (optimize for dev)
- Normal profile (restore defaults)

### ✅ **Analysis**
- Disk usage analysis
- Category breakdown
- Visualizations (charts)

---

## 🚧 **What's Scaffolded But Not Active**

### **State Machine**
- Code exists but not evaluating state transitions
- Not connected to monitoring system
- Needs integration with metrics collection

### **Enhanced Monitoring**
- Runaway process detection (code exists, not running)
- Build detection (code exists, not monitoring)
- Disk growth tracking (code exists, not tracking)
- Git repo detection (code exists, not scanning)

### **Cloud Sync**
- All client code exists
- Needs database/queue setup
- Needs environment variables
- Needs Inngest configuration

### **Safety System**
- Snapshot code exists
- Not creating snapshots before actions
- Rollback not functional

### **Sync Engine**
- Code exists but not started
- Not syncing to cloud
- Not managing intervals

---

## 📋 **Summary**

### **Current Capabilities** ✅
Your system is a **fully functional macOS performance monitoring and optimization tool** with:
- Real-time monitoring dashboard
- 6 operational actions (renderers, visuals, DNS, caches, disk, spotlight)
- 2 profiles (coding, normal)
- Disk analysis with visualizations
- REST API for all operations
- CLI interface for all operations

### **Future Capabilities** 🚧
The scaffolded code adds:
- Adaptive state machine (NORMAL/WARNING/CRITICAL/RECOVERY)
- Enhanced monitoring (runaway processes, builds, disk growth)
- Cloud sync (Neon + Upstash + Inngest)
- Safety system (snapshots, rollback)
- Adaptive sync intervals

### **Next Steps to Activate**
1. **State Machine**: Integrate with metrics collection
2. **Enhanced Monitoring**: Start monitoring processes/builds/disk
3. **Cloud Sync**: Set up Neon, Upstash, Inngest accounts
4. **Safety System**: Connect to action execution
5. **Sync Engine**: Initialize and start sync loop

---

## 🔧 **How Actions Work**

### **Flow**:
1. User clicks action in frontend (`ActionsPanel.tsx`)
2. Frontend calls API (`frontend/lib/api.ts`)
3. API endpoint receives request (`src/server.ts`)
4. Action module executes (`src/actions/*.ts`)
5. System command runs (e.g., `kill`, `defaults write`, `rm`)
6. Result returned to frontend
7. Dashboard refreshes

### **Safety**:
- Most actions require confirmation (frontend dialog)
- Some actions require `--yes` flag (CLI)
- DNS flush requires admin privileges
- Disk optimization keeps recent backups
- Docker cleanup requires `--include-risky` flag

---

## 📊 **Architecture**

```
Frontend (Next.js)
    ↓ HTTP Requests
Backend Server (Node.js HTTP)
    ↓ Function Calls
Action Modules (src/actions/*)
    ↓ System Commands
macOS System
```

**Current**: Simple, direct, fully operational
**Future**: Will add state machine, cloud sync, safety layers

