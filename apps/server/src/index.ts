import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServerApp } from './app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '0.0.0.0';
const STATIC_DIR =
  process.env.CLIENT_DIST_DIR || path.resolve(__dirname, '../../client/dist');

const serverApp = createServerApp({
  staticDir: STATIC_DIR,
  corsOrigin: process.env.CORS_ORIGIN || true,
});

serverApp.httpServer.listen(PORT, HOST, () => {
  console.log(`[dudemia-server] Listening on http://${HOST}:${PORT}`);
});

const shutdown = async () => {
  console.log('[dudemia-server] Shutting down gracefully...');
  await serverApp.close();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
