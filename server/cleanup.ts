import fs from 'fs';
import path from 'path';
import { getConfig } from './config.js';
import { getShareMetadata } from './shares.js';

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

export function startCleanupJob(): void {
  const cfg = getConfig();
  if (cfg.shareExpiryDays <= 0) {
    console.log('[cleanup] Share expiry disabled (shareExpiryDays = 0)');
    return;
  }

  console.log(`[cleanup] Share expiry enabled: ${cfg.shareExpiryDays} days. Checking every hour.`);
  runCleanup();
  setInterval(runCleanup, CLEANUP_INTERVAL_MS);
}

function runCleanup(): void {
  const cfg = getConfig();
  if (cfg.shareExpiryDays <= 0) return;

  const uploadsDir = path.resolve(cfg.uploadsDir);
  if (!fs.existsSync(uploadsDir)) return;

  const expiryMs = cfg.shareExpiryDays * 24 * 60 * 60 * 1000;
  const now = Date.now();
  let cleaned = 0;

  try {
    const entries = fs.readdirSync(uploadsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      const shareId = entry.name;
      const meta = getShareMetadata(shareId);
      if (!meta || !meta.createdAt) continue;

      const createdAt = new Date(meta.createdAt).getTime();
      if (now - createdAt > expiryMs) {
        const shareDir = path.join(uploadsDir, shareId);
        fs.rmSync(shareDir, { recursive: true, force: true });
        console.log(`[cleanup] Expired share removed: ${shareId}`);
        cleaned++;
      }
    }
  } catch (err: any) {
    console.error('[cleanup] Error during cleanup:', err.message);
  }

  if (cleaned > 0) {
    console.log(`[cleanup] Removed ${cleaned} expired share(s)`);
  }
}
