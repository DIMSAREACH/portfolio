import cloudinaryService from '../services/cloudinary.service';
import r2Service from '../services/r2.service';
import logger from './logger';

export function extractPublicId(url: string): string | null {
  if (!url || !url.includes('cloudinary.com')) return null;
  const parts = url.split('/upload/');
  if (parts.length < 2) return null;
  const afterUpload = parts[1];
  const withoutVersion = afterUpload.replace(/^v\d+\//, '');
  const lastDotIndex = withoutVersion.lastIndexOf('.');
  return lastDotIndex !== -1 ? withoutVersion.substring(0, lastDotIndex) : withoutVersion;
}

export function isR2Url(url?: string): boolean {
  return Boolean(
    url && (url.includes('.r2.dev') || url.includes('r2.cloudflarestorage.com')),
  );
}

/**
 * Safely deletes an uploaded asset from local storage, Cloudflare R2, or Cloudinary by URL.
 */
export async function deleteAssetByUrl(
  url?: string,
  resourceType: 'image' | 'raw' | 'video' = 'image',
): Promise<void> {
  if (!url) return;

  if (url.startsWith('/api/v1/uploads/')) {
    const relativePath = url.slice('/api/v1/uploads/'.length);
    await cloudinaryService.deleteFile(`local:${relativePath}`);
    return;
  }

  if (r2Service.isAvailable() && isR2Url(url)) {
    try {
      await r2Service.deleteFile(url);
    } catch (err) {
      logger.warn(`Could not delete R2 file (${url}):`, err);
    }
    return;
  }

  const publicId = extractPublicId(url);
  if (publicId) {
    try {
      if (resourceType === 'image') {
        await cloudinaryService.deleteFile(publicId);
      } else {
        await cloudinaryService.deleteFile(publicId, resourceType);
      }
    } catch (err) {
      logger.warn(`Could not delete Cloudinary file (${publicId}):`, err);
    }
  }
}

/**
 * Deletes an asset identified by storage publicId and/or URL (handling local: prefix before R2).
 */
export async function deleteAssetByPublicIdOrUrl(
  publicId?: string,
  url?: string,
  resourceType: 'image' | 'raw' | 'video' = 'raw',
): Promise<void> {
  if (!publicId) {
    await deleteAssetByUrl(url, resourceType);
    return;
  }

  try {
    if (publicId.startsWith('local:')) {
      await cloudinaryService.deleteFile(publicId, resourceType);
      return;
    }

    if (r2Service.isAvailable() && (publicId.includes('/') || isR2Url(url))) {
      await r2Service.deleteFile(publicId);
      return;
    }

    if (resourceType === 'image') {
      await cloudinaryService.deleteFile(publicId);
    } else {
      await cloudinaryService.deleteFile(publicId, resourceType);
    }
  } catch (err) {
    logger.warn(`Could not delete stored asset (${publicId}):`, err);
  }
}
