# mac-ops

Minimal Mac performance CLI for system health checks and quick fixes.

## Features

- **System Health Monitoring**: Check CPU, memory, and WindowServer performance
- **Cursor Process Management**: Kill runaway Cursor renderer processes
- **Visual Performance**: Toggle transparency and motion effects
- **DNS Cache Management**: Flush DNS cache for better connectivity
- **Spotlight Control**: Enable/disable Spotlight indexing for specific directories
- **Cache Cleaning**: Clean browser and application caches
- **Web Dashboard**: Optional localhost server for real-time status monitoring

## Install

```bash
# Using pnpm (recommended)
pnpm install
pnpm run build
pnpm link   # optional, to use `macops` globally

# Or using npm
npm install
npm run build
npm link   # optional, to use `macops` globally
```

## Usage

### Basic Commands

```bash
# Check system health
macops status

# Apply specific fixes
macops fix renderers
macops fix visuals
macops fix dns
macops fix spotlight off ~/code   # or: macops fix spotlight on ~/code
macops fix caches --yes

# Apply preset profiles
macops profile coding
macops profile normal

# Get help
macops --help
macops fix --help
```

### Advanced Options

```bash
# Custom CPU threshold for renderer killing
macops fix renderers --threshold 200

# Spotlight control with specific path
macops fix spotlight --state off --path ~/Downloads

# Clean caches with confirmation
macops fix caches
```

### Web Dashboard

#### Legacy HTML Dashboard

```bash
# Start the web server
pnpm run build && pnpm run serve
# Open http://localhost:3030
```

#### Modern Next.js Frontend (Recommended)

```bash
# Install frontend dependencies
cd frontend
pnpm install

# Start the backend server (from root directory)
pnpm run build && pnpm run serve

# In another terminal, start the frontend (from root directory)
pnpm run dev:frontend
# Or from frontend directory:
cd frontend && pnpm run dev

# Open http://localhost:3000
```

The Next.js frontend provides:
- Real-time system monitoring with auto-refresh
- Interactive action buttons for all optimizations
- Beautiful charts and visualizations for disk analysis
- Responsive design for mobile and desktop
- Toast notifications for action feedback

## Commands

### `macops status`
Shows a quick health snapshot including:
- CPU usage percentage
- WindowServer CPU usage
- Memory usage (used/total with swap)
- Color-coded warnings for high resource usage

### `macops fix <action>`
Applies targeted system fixes:

- **`renderers`**: Kills Cursor Helper (Renderer) processes above CPU threshold
- **`visuals`**: Reduces transparency and motion effects for better performance
- **`dns`**: Flushes DNS cache
- **`spotlight`**: Controls Spotlight indexing for a directory
- **`caches`**: Cleans browser and application caches
- **`all`**: Applies all fixes

### `macops profile <name>`
Applies preset configurations:

- **`coding`**: Optimizes for development (reduces visuals, kills high-CPU renderers)
- **`normal`**: Restores normal visual settings

## Deployment

This is a **local application**—it monitors and optimizes the Mac it runs on. Deployment means running both the API server and frontend on your machine.

### One-Command Deploy

```bash
# Development (frontend hot-reload)
pnpm run deploy:dev

# Production (built frontend)
pnpm run deploy
```

- **Backend API** → http://localhost:3030
- **Dashboard** → http://localhost:3000

Press `Ctrl+C` to stop both services.

## Configuration

### Environment variables (local)

| Variable       | Default              | Description                          |
|----------------|----------------------|--------------------------------------|
| `PORT`         | `3030`               | HTTP API server port                 |
| `SNAPSHOT_DIR` | `~/.mac-ops/snapshots` | Directory for pre-action snapshots |
| `STATE_DIR`    | `~/.mac-ops/state`   | Directory for state/history data     |
| `MAX_SNAPSHOTS`| `100`                | Maximum number of snapshots to keep  |
| `CORS_ORIGINS` | `http://localhost:3000, http://127.0.0.1:3000` | Comma-separated origins allowed for CORS (used when `NODE_ENV=production`) |
| `NODE_ENV`     | -                    | When `production`, CORS is restricted to `CORS_ORIGINS`; otherwise any origin is allowed |

### Optional cloud features

Cloud sync (Neon, Upstash, Inngest) is **optional** and not required for local use. The app works fully offline using local state and history. If you integrate cloud features, the following env vars are used:

| Variable                | Used by        | Description                    |
|-------------------------|----------------|--------------------------------|
| `neonConnectionString`  | Sync / state   | Neon Postgres connection URL  |
| `upstashQueueUrl`       | Sync           | Upstash Redis queue URL        |
| `inngestEventKey`       | Sync           | Inngest API key for events     |
| `inngestBaseUrl`        | Sync           | Inngest server base URL       |

When these are not set, state and history use the local store only. The frontend and API do not require cloud configuration.

## Requirements

- macOS
- Node.js 20+
- Admin privileges for some operations (DNS flush, Spotlight control)

## License

MIT
