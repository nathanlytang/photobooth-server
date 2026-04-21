import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { customAlphabet } from 'nanoid';

const nanoid = customAlphabet('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz');
import { getConfig, ResizeConfig } from './config.js';
import { resizePhoto } from './resize.js';

export interface ShareMetadata {
  sessionId?: string;
  shareId: string;
  shareUrl: string;
  eventName?: string | null;
  createdAt: string;
  startedAt?: string;
  endedAt?: string;
  photoCount: number;
  photos: { filename: string; capturedAt?: string }[];
  contact?: {
    email: string | null;
    phone: string | null;
  };
  resize?: ResizeConfig | null;
}

function uploadsDir(): string {
  return path.resolve(getConfig().uploadsDir);
}

function shareDir(shareId: string): string {
  return path.join(uploadsDir(), shareId);
}

function originalsDir(shareId: string): string {
  return path.join(shareDir(shareId), 'originals');
}

function thumbnailsDir(shareId: string): string {
  return path.join(shareDir(shareId), 'thumbnails');
}

function metadataPath(shareId: string): string {
  return path.join(shareDir(shareId), 'metadata.json');
}

export function createShare(options?: { resize?: ResizeConfig; shareId?: string }): ShareMetadata {
  const cfg = getConfig();
  const shareId = options?.shareId || nanoid(6);
  const dir = shareDir(shareId);

  fs.mkdirSync(path.join(dir, 'originals'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'thumbnails'), { recursive: true });

  const metadata: ShareMetadata = {
    shareId,
    shareUrl: `${cfg.baseUrl}/${shareId}`,
    createdAt: new Date().toISOString(),
    photoCount: 0,
    photos: [],
    resize: options?.resize || null,
  };

  fs.writeFileSync(metadataPath(shareId), JSON.stringify(metadata, null, 2));
  console.log(`[shares] Created share: ${shareId}`);
  return metadata;
}

export function shareExists(shareId: string): boolean {
  return fs.existsSync(shareDir(shareId)) && fs.existsSync(metadataPath(shareId));
}

export function getShareMetadata(shareId: string): ShareMetadata | null {
  const metaFile = metadataPath(shareId);
  if (!fs.existsSync(metaFile)) return null;
  try {
    return JSON.parse(fs.readFileSync(metaFile, 'utf-8'));
  } catch {
    return null;
  }
}

export function updateShareMetadata(shareId: string, metadata: Partial<ShareMetadata>): ShareMetadata | null {
  const existing = getShareMetadata(shareId);
  if (!existing) return null;

  const updated = { ...existing, ...metadata, shareId: existing.shareId, shareUrl: existing.shareUrl, createdAt: existing.createdAt };
  fs.writeFileSync(metadataPath(shareId), JSON.stringify(updated, null, 2));
  console.log(`[shares] Updated metadata for share: ${shareId}`);
  return updated;
}

export async function addPhoto(shareId: string, fileBuffer: Buffer, originalFilename: string): Promise<string> {
  const cfg = getConfig();
  const origDir = originalsDir(shareId);
  const thumbDir = thumbnailsDir(shareId);

  const filename = originalFilename;
  const origPath = path.join(origDir, filename);
  const thumbPath = path.join(thumbDir, filename);

  // Resize original — per-share resize (from photobooth) takes priority over server config
  const shareMeta = getShareMetadata(shareId);
  const shareResize = shareMeta?.resize;
  const processedBuffer = await resizePhoto(fileBuffer, shareResize || undefined);

  // Write original (or resized)
  fs.writeFileSync(origPath, processedBuffer);

  // Generate thumbnail
  await sharp(processedBuffer)
    .resize(cfg.thumbnailMaxDimension, cfg.thumbnailMaxDimension, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toFile(thumbPath);

  // Update metadata
  const meta = getShareMetadata(shareId);
  if (meta) {
    const alreadyExists = meta.photos.some(p => p.filename === filename);
    if (!alreadyExists) {
      meta.photos.push({ filename, capturedAt: new Date().toISOString() });
      meta.photoCount = meta.photos.length;
      fs.writeFileSync(metadataPath(shareId), JSON.stringify(meta, null, 2));
    }
  }

  console.log(`[shares] Added photo ${filename} to share ${shareId}`);
  return filename;
}

export function getOriginalPath(shareId: string, filename: string): string | null {
  const p = path.join(originalsDir(shareId), filename);
  return fs.existsSync(p) ? p : null;
}

export function getThumbnailPath(shareId: string, filename: string): string | null {
  const p = path.join(thumbnailsDir(shareId), filename);
  return fs.existsSync(p) ? p : null;
}

export function getOriginalsDirPath(shareId: string): string {
  return originalsDir(shareId);
}
