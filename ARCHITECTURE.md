# mac-ops Architecture Documentation

## Overview

**mac-ops** is a comprehensive macOS performance monitoring and optimization tool that provides both CLI and web interfaces for system health checks, maintenance, and optimization. It's built as a dual-mode application: a command-line tool for terminal users and a modern Next.js web dashboard for visual monitoring and control.

---

## System Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      User Interface Layer                    │
├──────────────────────┬──────────────────────────────────────┤
│   CLI Interface      │      Web Dashboard (Next.js)        │
│   (src/index.ts)     │      (frontend/)                     │
└──────────┬───────────┴──────────────┬──────────────────────┘
           │                           │
           │                           │ HTTP/REST API
           │                           │
┌──────────▼──────────────────────────▼──────────────────────┐
│                    Backend Core Layer                        │
├─────────────────────────────────────────────────────────────┤
│  • Metrics Collection (src/metrics.ts)                      │
│  • HTTP Server (src/server.ts)                              │
│  • Action Modules (src/actions/*.ts)                       │
└─────────────────────────────────────────────────────────────┘
           │
           │ System Calls (execa, systeminformation)
           │
┌──────────▼──────────────────────────────────────────────────┐
│                  macOS System Layer                          │
│  • Process Management (ps, kill)                            │
│  • File System (fs, du, find)                               │
│  • System Preferences (defaults)                            │
│  • DNS Cache (dscacheutil, mDNSResponder)                  │
│  • Spotlight (mdutil)                                       │
└──────────────────────────────────────────────────────────────┘
```

---

## Component Breakdown

### 1. Backend Core (`src/`)

#### 1.1 CLI Entry Point (`src/index.ts`)
- **Purpose**: Command-line interface using Commander.js
- **Commands**:
  - `macops status` - Display system health snapshot
  - `macops fix <action>` - Apply targeted fixes
  - `macops analyze` - Analyze disk usage
  - `macops profile <name>` - Apply preset configurations
- **Features**:
  - Color-coded terminal output (using Chalk)
  - Interactive prompts (using Inquirer)
  - Error handling and validation
  - Dry-run mode support

#### 1.2 Metrics Collection (`src/metrics.ts`)
- **Purpose**: Collect and analyze system metrics
- **Key Functions**:
  - `snapshot()`: Collects real-time system metrics
    - CPU load (via systeminformation)
    - Memory usage (active, total, swap)
    - WindowServer CPU (via ps command)
    - Disk usage (root filesystem)
  - `getHealthStatus()`: Analyzes metrics and returns health level
    - Levels: `good`, `warning`, `critical`
    - Thresholds:
      - CPU > 90% = critical, > 80% = warning
      - WindowServer > 50% = critical, > 30% = warning
      - Swap > 2GB = critical, > 0.5GB = warning
      - Disk > 95% = critical, > 85% = warning

#### 1.3 HTTP Server (`src/server.ts`)
- **Purpose**: REST API server for web frontend
- **Port**: 3030 (configurable via PORT env var)
- **Endpoints**:
  
  **GET Endpoints:**
  - `/` - Legacy HTML dashboard (auto-refreshing)
  - `/api/status` or `/status.json` - JSON status API
  - `/api/health` - Health check endpoint
  - `/api/analysis?full=true&category=...` - Disk analysis API
  
  **POST Endpoints:**
  - `/api/fix/renderers` - Kill Cursor renderer processes
  - `/api/fix/visuals` - Toggle visual effects
  - `/api/fix/dns` - Flush DNS cache
  - `/api/fix/caches` - Clean application caches
  - `/api/fix/disk` - Optimize disk space
  - `/api/fix/spotlight` - Control Spotlight indexing
  - `/api/profile/:name` - Apply profiles (coding/normal)

- **Features**:
  - CORS configurable (restricted to localhost when not in development)
  - JSON request/response handling with Zod validation
  - Error handling and status codes
  - Legacy HTML dashboard generation

- **Configuration**: See README "Configuration" for env vars. Optional cloud (Neon, Upstash, Inngest) uses `neonConnectionString`, `upstashQueueUrl`, `inngestEventKey`, `inngestBaseUrl` when set; otherwise state/history use local store only.

#### 1.4 Action Modules (`src/actions/`)

Each action module is self-contained and handles a specific optimization task:

##### `kill-cursor.ts`
- **Purpose**: Kill runaway Cursor Helper (Renderer) processes
- **Functions**:
  - `findCursorRenderers(threshold)`: Find processes above CPU threshold
  - `killCursorRenderers(options)`: Kill matching processes
- **Implementation**: Uses `ps` and `kill -9` commands

##### `reduce-visuals.ts`
- **Purpose**: Toggle macOS visual accessibility settings
- **Functions**:
  - `setVisuals(reduce, options)`: Set reduce transparency/motion
  - `getVisuals()`: Get current visual settings
  - `toggleVisuals(options)`: Toggle current state
- **Implementation**: Uses `defaults write` to modify system preferences

##### `flush-dns.ts`
- **Purpose**: Flush DNS cache for better connectivity
- **Functions**:
  - `flushDNS(options)`: Flush DNS cache
  - `canFlushDNS()`: Check if admin privileges available
- **Implementation**: Uses `sudo dscacheutil -flushcache` and `killall -HUP mDNSResponder`
- **Requires**: Admin privileges (sudo)

##### `spotlight.ts`
- **Purpose**: Control Spotlight indexing for specific directories
- **Functions**:
  - `spotlight(state, path, options)`: Enable/disable indexing
  - `getSpotlightStatus(path)`: Get current Spotlight status
- **Implementation**: Uses `mdutil -i on/off` and `mdutil -E` commands

##### `clean-caches.ts`
- **Purpose**: Clean browser and application caches
- **Targets**:
  - Chrome, Cursor, Safari, Firefox, Edge caches
  - Xcode caches
  - VS Code caches
- **Functions**:
  - `getCacheInfo()`: Scan for cache directories
  - `cleanCaches(options)`: Remove cache directories
- **Implementation**: Uses `fs.rm()` to delete directories, recreates empty dirs

##### `analyze-disk.ts`
- **Purpose**: Analyze disk usage by category
- **Functions**:
  - `quickScan(options)`: Fast scan of large files/directories
  - `fullScan(options)`: Comprehensive analysis
  - `analyzeDisk(options)`: Main entry point
  - `formatAnalysis()`: Format results for display
- **Categories**: System, Caches, Logs, Applications, Developer, Node/npm, Docker, Downloads, iOS Backups, Trash, Homebrew, Time Machine, User Files, Other
- **Implementation**: Uses `find` and `du` commands to scan filesystem

##### `optimize-disk.ts`
- **Purpose**: Comprehensive disk optimization
- **Optimizations**:
  - System logs (30+ days old)
  - Xcode DerivedData
  - npm cache
  - Homebrew cache
  - Time Machine local snapshots
  - Trash
  - iOS backups (keeps most recent)
  - Docker (optional, requires --include-risky)
- **Functions**: Individual cleanup functions for each category
- **Returns**: Array of `OptimizationResult` with size freed and items cleaned

---

### 2. Frontend (`frontend/`)

#### 2.1 Technology Stack
- **Framework**: Next.js 14+ (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **Charts**: Recharts
- **Architecture**: React Server Components + Client Components

#### 2.2 Project Structure

```
frontend/
├── app/
│   ├── layout.tsx          # Root layout
│   ├── page.tsx            # Dashboard page
│   ├── analysis/
│   │   └── page.tsx        # Disk analysis page
│   └── globals.css         # Global styles
├── components/
│   ├── StatusCard.tsx      # Metric display card
│   ├── HealthStatus.tsx    # Health indicator
│   └── ActionsPanel.tsx   # Action buttons panel
└── lib/
    ├── api.ts             # API client functions
    └── types.ts           # TypeScript type definitions
```

#### 2.3 Key Components

##### Dashboard (`app/page.tsx`)
- **Features**:
  - Real-time metrics display (auto-refresh every 5 seconds)
  - Status cards for CPU, Memory, Disk, WindowServer
  - Health status indicator
  - Actions panel
  - Recommendations based on health
- **State Management**: React hooks (useState, useEffect)
- **API Integration**: Uses `getStatus()` from API client

##### Disk Analysis (`app/analysis/page.tsx`)
- **Features**:
  - Pie chart for category distribution
  - Bar chart for top categories
  - Category breakdown table
  - Largest files/directories lists
  - Recommendations
- **Charts**: Recharts library
- **Toggle**: Quick scan vs full scan

##### Components

**StatusCard**:
- Displays single metric (CPU, Memory, etc.)
- Minimalist design (white/black theme)
- Hover effects

**HealthStatus**:
- Shows system health level
- Lists issues if any
- Color-coded borders

**ActionsPanel**:
- Grid of action buttons
- Confirmation dialogs for destructive actions
- Toast notifications
- Spotlight control input
- Profile buttons

#### 2.4 API Client (`lib/api.ts`)
- **Base URL**: `http://localhost:3030` (configurable via `NEXT_PUBLIC_API_URL`)
- **Functions**: Wrapper functions for all API endpoints
- **Error Handling**: Throws errors with descriptive messages
- **Type Safety**: Full TypeScript typing

---

## Data Flow

### CLI Flow
```
User Command → Commander.js Parser → Action Module → System Call → Result → Terminal Output
```

### Web Dashboard Flow
```
Browser → Next.js Page → API Client → HTTP Request → Backend Server → Action Module → System Call → JSON Response → React State → UI Update
```

### Metrics Collection Flow
```
System Information Library → Metrics Snapshot → Health Analysis → Status Object → Display/API
```

---

## Key Technologies & Dependencies

### Backend Dependencies
- **commander**: CLI argument parsing
- **chalk**: Terminal colors
- **inquirer**: Interactive prompts
- **execa**: Execute shell commands
- **systeminformation**: Cross-platform system info
- **TypeScript**: Type safety

### Frontend Dependencies
- **next**: React framework
- **react/react-dom**: UI library
- **recharts**: Charting library
- **tailwindcss**: Utility-first CSS
- **typescript**: Type safety

---

## Configuration

### Backend (`tsconfig.json`)
- Target: ES2022
- Module: ES2022
- Strict mode enabled
- Output: `dist/` directory

### Frontend (`tsconfig.json`)
- Next.js optimized config
- Path aliases: `@/*` → `./*`
- Strict mode enabled

### Environment Variables
- `PORT`: Backend server port (default: 3030)
- `NEXT_PUBLIC_API_URL`: Frontend API base URL (default: http://localhost:3030)

---

## Build & Deployment

### Backend Build
```bash
pnpm run build  # Compiles TypeScript to dist/
```

### Frontend Build
```bash
cd frontend && pnpm run build  # Next.js production build
```

### Development
```bash
# Backend server
pnpm run dev:server

# Frontend (separate terminal)
pnpm run dev:frontend
```

---

## Security Considerations

1. **Admin Privileges**: Some actions (DNS flush, Spotlight) require sudo
2. **Process Killing**: Can kill processes by PID (destructive)
3. **File Deletion**: Cache cleaning and disk optimization delete files
4. **CORS**: Currently allows all origins (`*`) - should be restricted in production
5. **No Authentication**: Server has no auth - intended for localhost only

---

## Performance Characteristics

### Metrics Collection
- **Frequency**: On-demand or every 5 seconds (web dashboard)
- **Overhead**: Low (uses native system calls)
- **WindowServer Detection**: Best-effort (may fail silently)

### Disk Analysis
- **Quick Scan**: ~5-10 seconds (scans large files/dirs)
- **Full Scan**: ~30-60 seconds (comprehensive filesystem scan)
- **Memory**: Moderate (loads file lists into memory)

### Action Execution
- **Cache Cleaning**: Fast (file deletion)
- **Disk Optimization**: Moderate (multiple cleanup operations)
- **DNS Flush**: Fast (single command, may prompt for password)

---

## Limitations

1. **macOS Only**: Designed specifically for macOS (uses macOS-specific commands)
2. **No Process Monitoring**: Doesn't monitor processes continuously
3. **Limited Error Recovery**: Some operations may fail silently
4. **No History/Logging**: Doesn't track action history
5. **Single User**: No multi-user support
6. **No Scheduling**: No cron-like scheduling of optimizations

---

## Extension Points

### Adding New Actions
1. Create new file in `src/actions/`
2. Export action functions
3. Add CLI command in `src/index.ts`
4. Add API endpoint in `src/server.ts`
5. Add frontend button in `components/ActionsPanel.tsx`

### Adding New Metrics
1. Extend `Snapshot` type in `src/metrics.ts`
2. Add collection logic in `snapshot()`
3. Add health check in `getHealthStatus()`
4. Update frontend `StatusCard` components

### Custom Profiles
1. Add profile logic in `src/index.ts` `applyProfile()`
2. Add API endpoint in `src/server.ts`
3. Add frontend button in `components/ActionsPanel.tsx`

---

## File Structure Summary

```
mac-ops/
├── src/                    # Backend source code
│   ├── index.ts           # CLI entry point
│   ├── server.ts           # HTTP server
│   ├── metrics.ts          # Metrics collection
│   └── actions/            # Action modules
│       ├── kill-cursor.ts
│       ├── reduce-visuals.ts
│       ├── flush-dns.ts
│       ├── spotlight.ts
│       ├── clean-caches.ts
│       ├── analyze-disk.ts
│       └── optimize-disk.ts
├── frontend/               # Next.js frontend
│   ├── app/                # Next.js app router
│   ├── components/        # React components
│   └── lib/                # Utilities
├── dist/                   # Compiled backend (generated)
├── package.json            # Backend dependencies
└── tsconfig.json           # TypeScript config
```

---

## Design Philosophy

1. **Modularity**: Each action is a separate module
2. **Type Safety**: Full TypeScript coverage
3. **Dual Interface**: CLI for power users, Web for visual monitoring
4. **Minimal Dependencies**: Only essential packages
5. **macOS Native**: Uses native macOS tools and commands
6. **User Control**: Confirmation prompts for destructive actions
7. **Clean Design**: Minimalist, Apple-inspired UI

---

This architecture provides a solid foundation for macOS system monitoring and optimization while maintaining code clarity and extensibility.

