import sharp from 'sharp';
import { getConfig, getPreset, type ResizeConfig } from './config.js';

/**
 * Resizes an image buffer according to the resize config.
 * If a per-share override is provided (from photobooth session), it takes priority.
 * Falls back to the server's global resize config.
 * If neither is enabled, returns the buffer unchanged.
 */
export async function resizePhoto(buffer: Buffer, shareResize?: ResizeConfig): Promise<Buffer> {
  const cfg = getConfig();

  // Per-share resize (from photobooth) takes priority over server config.
  // If shareResize is explicitly provided (even with enabled:false), it blocks server resize.
  // Only fall back to server config when shareResize is absent/undefined.
  const resize = shareResize !== undefined ? shareResize : cfg.resize;

  if (!resize || !resize.enabled) {
    return buffer;
  }

  let longEdge: number | null = null;
  let quality = resize.quality ?? 85;

  switch (resize.mode) {
    case 'preset': {
      const presetName = resize.preset;
      if (!presetName) {
        console.warn('[resize] No preset specified, skipping resize');
        return buffer;
      }
      const preset = getPreset(presetName);
      if (!preset) {
        console.warn(`[resize] Preset "${presetName}" not found in presets.json, skipping resize`);
        return buffer;
      }
      longEdge = preset.longEdge;
      quality = resize.quality ?? preset.quality;
      break;
    }

    case 'longEdge': {
      longEdge = resize.longEdge ?? null;
      break;
    }

    case 'percentage': {
      const pct = resize.percentage;
      if (!pct) {
        console.warn('[resize] No percentage specified, skipping resize');
        return buffer;
      }
      // Get original dimensions to compute target
      const meta = await sharp(buffer).metadata();
      if (meta.width && meta.height) {
        const targetWidth = Math.round(meta.width * (pct / 100));
        const targetHeight = Math.round(meta.height * (pct / 100));
        return sharp(buffer)
          .resize(targetWidth, targetHeight, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality })
          .toBuffer();
      }
      return buffer;
    }

    default:
      return buffer;
  }

  // longEdge mode (also used by presets)
  if (longEdge && longEdge > 0) {
    return sharp(buffer)
      .resize(longEdge, longEdge, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality })
      .toBuffer();
  }

  // fullSize preset or no longEdge — just re-encode
  return sharp(buffer)
    .jpeg({ quality })
    .toBuffer();
}
