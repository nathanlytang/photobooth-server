import { Router, Request, Response } from 'express';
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

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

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
router.post('/api/shares/:id/photos', requireAuth, upload.single('photo'), async (req: Request, res: Response) => {
  const id = req.params.id as string;

  if (!shareExists(id)) {
    res.status(404).json({ error: 'Share not found' });
    return;
  }

  if (!req.file) {
    res.status(400).json({ error: 'No photo file provided' });
    return;
  }

  try {
    const filename = await addPhoto(id, req.file.buffer, req.file.originalname);
    res.status(201).json({ filename });
  } catch (err: any) {
    console.error('[api] Error uploading photo:', err.message);
    res.status(500).json({ error: 'Failed to process photo' });
  }
});

// Upload/update metadata
router.put('/api/shares/:id/metadata', requireAuth, (req: Request, res: Response) => {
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
router.get('/api/shares/:id', (req: Request, res: Response) => {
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
router.get('/api/shares/:id/photos/:filename', (req: Request, res: Response) => {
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
router.get('/api/shares/:id/photos/:filename/thumb', (req: Request, res: Response) => {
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
router.get('/api/shares/:id/download', (req: Request, res: Response) => {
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
