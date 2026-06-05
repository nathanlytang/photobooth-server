import express, { ErrorRequestHandler, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import { loadConfig } from './config.js';
import routes from './routes.js';
import { startCleanupJob } from './cleanup.js';

const config = loadConfig();

const app = express();

// Behind nginx on loopback — trust the proxy so req.ip reflects X-Forwarded-For.
app.set('trust proxy', 'loopback');
app.disable('x-powered-by');

app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(cors({ origin: config.baseUrl, credentials: false }));
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// API routes
app.use(routes);

// Serve React SPA for gallery frontend
const clientDist = path.join(process.cwd(), 'dist', 'client');
app.use(express.static(clientDist));

// SPA fallback: any non-API route serves index.html
app.get(/^(?!\/api).*/, (_req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'));
});

// Centralized error handler: log details, return generic message.
const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  console.error(`[error] ${req.method} ${req.path}:`, err?.message || err);
  if (res.headersSent) return;
  res.status(500).json({ error: 'Internal server error' });
};
app.use(errorHandler);

// Bind to loopback only — nginx terminates TLS and proxies in.
app.listen(config.port, '127.0.0.1', () => {
  console.log(`[server] Gallery server running at http://127.0.0.1:${config.port}`);
  console.log(`[server] Base URL: ${config.baseUrl}`);
});

// Start cleanup job
startCleanupJob();
