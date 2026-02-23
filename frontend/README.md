# mac-ops Frontend

Modern Next.js frontend for the mac-ops dashboard.

## Getting Started

First, install dependencies:

```bash
pnpm install
```

Then, make sure the mac-ops server is running on port 3030:

```bash
# From the root directory
pnpm run build && pnpm run serve
```

Finally, run the development server:

```bash
pnpm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the dashboard.

## Features

- Real-time system monitoring (CPU, Memory, Disk, WindowServer)
- Health status indicators
- Quick action buttons for optimizations
- Disk analysis with visual charts
- Responsive design for mobile and desktop

## Environment Variables

You can configure the API URL by creating a `.env.local` file:

```
NEXT_PUBLIC_API_URL=http://localhost:3030
```

## Build for Production

```bash
pnpm run build
pnpm start
```

