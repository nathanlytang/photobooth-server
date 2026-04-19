import express from 'express';
import cors from 'cors';
import path from 'path';
import { loadConfig } from './config.js';
import routes from './routes.js';
import { startCleanupJob } from './cleanup.js';

const config = loadConfig();

const app = express();
app.use(cors());
app.use(express.json());

// API routes
app.use(routes);

// Serve React SPA for gallery frontend
const clientDist = path.join(process.cwd(), 'dist', 'client');
app.use(express.static(clientDist));

// SPA fallback: any non-API route serves index.html
app.get(/^(?!\/api).*/, (_req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'));
});

app.listen(config.port, () => {
  console.log(`[server] Gallery server running at http://localhost:${config.port}`);
  console.log(`[server] Base URL: ${config.baseUrl}`);
});

// Start cleanup job
startCleanupJob();
