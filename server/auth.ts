import { Request, Response, NextFunction } from 'express';
import { timingSafeEqual } from 'crypto';
import { getConfig } from './config.js';

function tokensMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  // timingSafeEqual requires equal-length buffers; short-circuit on length mismatch
  // (length itself is not secret in this protocol).
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or invalid Authorization header' });
    return;
  }

  const token = authHeader.slice(7);
  if (!tokensMatch(token, getConfig().authToken)) {
    res.status(403).json({ error: 'Invalid auth token' });
    return;
  }

  next();
}
