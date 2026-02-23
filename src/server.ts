import http from 'node:http';
import chalk from 'chalk';
import { sendError } from './server/utils.js';
import { getHandler } from './server/router.js';
import { registerAllRoutes } from './server/routes.js';

const port = process.env.PORT ? parseInt(process.env.PORT) : 3030;

const ALLOWED_ORIGINS = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map(s => s.trim())
  : ['http://localhost:3000', 'http://127.0.0.1:3000'];
const CORS_ALLOW_ANY = process.env.NODE_ENV !== 'production';

registerAllRoutes();

/**
 * Create and start the web server
 */
function startServer() {
  const server = http.createServer(async (req, res) => {
    try {
      const origin = req.headers.origin;
      if (CORS_ALLOW_ANY) {
        res.setHeader('Access-Control-Allow-Origin', '*');
      } else if (origin && ALLOWED_ORIGINS.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
      }
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      // Handle OPTIONS preflight
      if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
      }
      
      const url = req.url?.split('?')[0] ?? '';
      const method = req.method ?? 'GET';
      const handler = getHandler(method, url);
      if (handler) {
        await handler(req, res);
        return;
      }
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found' }));
      
    } catch (error) {
      console.error('Server error:', error);
      sendError(res, 500, error instanceof Error ? error.message : 'Internal Server Error');
    }
  });
  
  server.listen(port, () => {
    console.log(chalk.green(`🚀 mac-ops web server running at:`));
    console.log(chalk.cyan(`   http://localhost:${port}`));
    console.log(chalk.cyan(`   http://localhost:${port}/status.json`));
    console.log(chalk.gray(`\nPress Ctrl+C to stop`));
  });
  
  // Graceful shutdown
  process.on('SIGINT', () => {
    console.log(chalk.yellow('\n\nShutting down server...'));
    server.close(() => {
      console.log(chalk.green('Server stopped'));
      process.exit(0);
    });
  });
  
  process.on('SIGTERM', () => {
    server.close(() => {
      process.exit(0);
    });
  });
}

// Start the server
startServer();
