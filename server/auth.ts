import { Request, Response, NextFunction } from 'express';
import { getConfig } from './config.js';

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or invalid Authorization header' });
    return;
  }

  const token = authHeader.slice(7);
  if (token !== getConfig().authToken) {
    res.status(403).json({ error: 'Invalid auth token' });
    return;
  }

  next();
}
