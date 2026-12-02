import sharp from 'sharp';
import logger from './logger';

export interface OptimizedImageResult {
  buffer: Buffer;
  optimized: boolean;
}

/**
 * Resize overly wide images (<= maxWidth px without upscaling), auto-orient EXIF,
 * and re-encode to compressed WebP for local/object storage.
 * Falls back cleanly to the original buffer if sharp cannot decode the payload.
 */
export async function optimizeImageBuffer(
  fileBuffer: Buffer,
  maxWidth = 1920,
): Promise<OptimizedImageResult> {
  if (!fileBuffer || fileBuffer.length === 0) {
    return { buffer: fileBuffer, optimized: false };
  }

  try {
    const metadata = await sharp(fileBuffer, { failOn: 'error' }).metadata();
    const webpBuffer = await sharp(fileBuffer)
      .rotate()
      .resize({ width: maxWidth, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();

    // If source was already WebP and didn't shrink (and wasn't downscaled), keep original
    const wasResized = Boolean(metadata.width && metadata.width > maxWidth);
    if (metadata.format === 'webp' && !wasResized && webpBuffer.length >= fileBuffer.length) {
      return { buffer: fileBuffer, optimized: false };
    }

    return { buffer: webpBuffer, optimized: true };
  } catch (err) {
    logger.debug('Skipping image WebP optimization; keeping original buffer', {
      reason: err instanceof Error ? err.message : String(err),
    });
    return { buffer: fileBuffer, optimized: false };
  }
}
