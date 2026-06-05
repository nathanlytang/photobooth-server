import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import archiver from 'archiver';
import fs from 'fs';
import path from 'path';
import { requireAuth } from './auth.js';
import {
  createShare,
  shareExists,
  getShareMetadata,
  updateShareMetadata,
  addPhoto,
  getOriginalPath,
  getThumbnailPath,
  getOriginalsDirPath,
} from './shares.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
});

// Share IDs are nanoid-generated alphanumerics. The photobooth may also pass
// session-style IDs, so accept underscore/dash up to a generous bound.
const SHARE_ID_RE = /^[A-Za-z0-9_-]{4,64}$/;
// Image filenames written to disk. No path separators, no leading dot, no NUL.
const FILENAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

function validateShareId(req: Request, res: Response, next: NextFunction): void {
  const id = req.params.id;
  if (typeof id !== 'string' || !SHARE_ID_RE.test(id)) {
    res.status(400).json({ error: 'Invalid share id' });
    return;
  }
  next();
}

function validateFilename(req: Request, res: Response, next: NextFunction): void {
  const filename = req.params.filename;
  if (typeof filename !== 'string' || !FILENAME_RE.test(filename) || filename.includes('\0')) {
    res.status(400).json({ error: 'Invalid filename' });
    return;
  }
  next();
}

const router = Router();

// --- Authenticated routes (photobooth → server) ---

// Create a new share
router.post('/api/shares', requireAuth, (req: Request, res: Response) => {
  try {
    const share = createShare({ shareId: req.body?.shareId, resize: req.body?.resize });
    res.status(201).json({ shareId: share.shareId, shareUrl: share.shareUrl });
  } catch (err: any) {
    console.error('[api] Error creating share:', err.message);
    res.status(500).json({ error: 'Failed to create share' });
  }
});

// Upload a photo to a share
router.post('/api/shares/:id/photos', requireAuth, validateShareId, upload.single('photo'), async (req: Request, res: Response) => {
  const id = req.params.id as string;

  if (!shareExists(id)) {
    res.status(404).json({ error: 'Share not found' });
    return;
  }

  if (!req.file) {
    res.status(400).json({ error: 'No photo file provided' });
    return;
  }

  const safeName = path.basename(req.file.originalname || '');
  if (!FILENAME_RE.test(safeName) || safeName.includes('\0')) {
    res.status(400).json({ error: 'Invalid filename' });
    return;
  }

  try {
    const filename = await addPhoto(id, req.file.buffer, safeName);
    res.status(201).json({ filename });
  } catch (err: any) {
    console.error('[api] Error uploading photo:', err.message);
    res.status(500).json({ error: 'Failed to process photo' });
  }
});

// Upload/update metadata
router.put('/api/shares/:id/metadata', requireAuth, validateShareId, (req: Request, res: Response) => {
  const id = req.params.id as string;

  if (!shareExists(id)) {
    res.status(404).json({ error: 'Share not found' });
    return;
  }

  try {
    const updated = updateShareMetadata(id, req.body);
    res.json(updated);
  } catch (err: any) {
    console.error('[api] Error updating metadata:', err.message);
    res.status(500).json({ error: 'Failed to update metadata' });
  }
});

// --- Public routes (guest browser) ---

// Get share metadata
router.get('/api/shares/:id', validateShareId, (req: Request, res: Response) => {
  const id = req.params.id as string;
  const meta = getShareMetadata(id);

  if (!meta) {
    res.status(404).json({ error: 'Share not found or expired' });
    return;
  }

  // Return sanitized metadata (no contact or resize info to public)
  const { contact, resize, ...publicMeta } = meta;
  res.json(publicMeta);
});

// Serve original photo
router.get('/api/shares/:id/photos/:filename', validateShareId, validateFilename, (req: Request, res: Response) => {
  const id = req.params.id as string;
  const filename = req.params.filename as string;
  const filePath = getOriginalPath(id, filename);

  if (!filePath) {
    res.status(404).json({ error: 'Photo not found' });
    return;
  }

  res.sendFile(filePath);
});

// Serve thumbnail
router.get('/api/shares/:id/photos/:filename/thumb', validateShareId, validateFilename, (req: Request, res: Response) => {
  const id = req.params.id as string;
  const filename = req.params.filename as string;
  const filePath = getThumbnailPath(id, filename);

  if (!filePath) {
    res.status(404).json({ error: 'Thumbnail not found' });
    return;
  }

  res.sendFile(filePath);
});

// Download all photos as zip
router.get('/api/shares/:id/download', validateShareId, (req: Request, res: Response) => {
  const id = req.params.id as string;
  const meta = getShareMetadata(id);

  if (!meta) {
    res.status(404).json({ error: 'Share not found or expired' });
    return;
  }

  const origDir = getOriginalsDirPath(id);
  if (!fs.existsSync(origDir)) {
    res.status(404).json({ error: 'No photos found' });
    return;
  }

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="photos-${id}.zip"`);

  const archive = archiver('zip', { zlib: { level: 5 } });
  archive.on('error', (err) => {
    console.error('[api] Zip error:', err.message);
    res.status(500).end();
  });

  archive.pipe(res);

  for (const photo of meta.photos) {
    const photoPath = path.join(origDir, photo.filename);
    if (fs.existsSync(photoPath)) {
      archive.file(photoPath, { name: photo.filename });
    }
  }

  archive.finalize();
});

export default router;
