import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { UploadApiOptions, UploadApiResponse } from 'cloudinary';
import cloudinary from '../config/cloudinary';
import config from '../config/environment';
import logger from '../utils/logger';
import { optimizeImageBuffer } from '../utils/imageOptimizer';

export const LOCAL_UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

const isPlaceholderCredential = (val?: string): boolean => {
  if (!val) return true;
  const normalized = val.trim().toLowerCase();
  return (
    normalized.length === 0 ||
    normalized.startsWith('dev_') ||
    normalized.startsWith('your-') ||
    normalized.startsWith('your_') ||
    normalized === 'dev_cloud' ||
    normalized.includes('<')
  );
};

const detectExtensionFromBuffer = (
  buffer: Buffer,
  fallback: string,
): string => {
  if (buffer.length >= 4) {
    // PNG
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
      return 'png';
    }
    // JPEG
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return 'jpg';
    }
    // GIF
    if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) {
      return 'gif';
    }
    // PDF (%PDF)
    if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) {
      return 'pdf';
    }
    // WEBP (RIFF....WEBP)
    if (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'webp';
    }
  }
  return fallback;
};

export interface CloudinaryUploadResult {
  url: string;
  secureUrl: string;
  publicId: string;
  width?: number;
  height?: number;
  format?: string;
  bytes: number;
  resourceType: string;
}

export interface CloudinaryDeleteResult {
  result: string;
}

export class CloudinaryService {
  private isCloudinaryConfigured(): boolean {
    return (
      !isPlaceholderCredential(config.CLOUDINARY_CLOUD_NAME) &&
      !isPlaceholderCredential(config.CLOUDINARY_API_KEY) &&
      !isPlaceholderCredential(config.CLOUDINARY_API_SECRET)
    );
  }

  private async saveToLocalDisk(
    fileBuffer: Buffer,
    folder: string,
    resourceType: 'image' | 'raw' | 'video',
    fallbackExt: string,
  ): Promise<CloudinaryUploadResult> {
    let bufferToWrite = fileBuffer;
    let ext = detectExtensionFromBuffer(fileBuffer, fallbackExt);

    if (resourceType === 'image') {
      const optimized = await optimizeImageBuffer(fileBuffer);
      if (optimized.optimized) {
        bufferToWrite = optimized.buffer;
        ext = 'webp';
      }
    }

    const safeFolder = folder
      .replace(/^\/+|\/+$/g, '')
      .replace(/\.\./g, '')
      .replace(/[^a-zA-Z0-9/_-]/g, '_');
    const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const targetDir = path.resolve(LOCAL_UPLOADS_DIR, safeFolder);

    if (!targetDir.startsWith(LOCAL_UPLOADS_DIR)) {
      throw new Error('Invalid upload target directory');
    }

    await fs.promises.mkdir(targetDir, { recursive: true });
    const fullPath = path.join(targetDir, uniqueName);
    await fs.promises.writeFile(fullPath, bufferToWrite);

    const relativePosix = `${safeFolder}/${uniqueName}`.replace(/\\/g, '/');
    const publicUrl = `/api/v1/uploads/${relativePosix}`;

    logger.info(`Saved file to local storage: ${publicUrl} (${bufferToWrite.length} bytes)`);

    return {
      url: publicUrl,
      secureUrl: publicUrl,
      publicId: `local:${relativePosix}`,
      format: ext,
      bytes: bufferToWrite.length,
      resourceType,
    };
  }

  /**
   * Helper to upload a buffer stream to Cloudinary
   */
  private uploadFromBuffer(
    fileBuffer: Buffer,
    options: UploadApiOptions,
  ): Promise<CloudinaryUploadResult> {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        options,
        (error, result?: UploadApiResponse) => {
          if (error || !result) {
            logger.error('Cloudinary upload stream error:', error);
            return reject(error || new Error('Cloudinary upload failed'));
          }

          resolve({
            url: result.url,
            secureUrl: result.secure_url,
            publicId: result.public_id,
            width: result.width,
            height: result.height,
            format: result.format,
            bytes: result.bytes,
            resourceType: result.resource_type,
          });
        },
      );

      stream.end(fileBuffer);
    });
  }

  /**
   * Upload an image buffer to Cloudinary with automatic optimization (q_auto, f_auto),
   * or persist to local disk storage when external cloud storage is not configured.
   */
  async uploadImage(
    fileBuffer: Buffer,
    folder: string,
    publicId?: string,
  ): Promise<CloudinaryUploadResult> {
    if (config.NODE_ENV !== 'test' && !this.isCloudinaryConfigured()) {
      return await this.saveToLocalDisk(fileBuffer, folder, 'image', 'jpg');
    }

    const options: UploadApiOptions = {
      folder,
      resource_type: 'image',
      transformation: [{ quality: 'auto', fetch_format: 'auto' }],
    };

    if (publicId) {
      options.public_id = publicId;
    }

    try {
      return await this.uploadFromBuffer(fileBuffer, options);
    } catch (err) {
      if (config.NODE_ENV === 'development') {
        logger.warn('Cloudinary upload failed in development mode, falling back to local storage:', err);
        return await this.saveToLocalDisk(fileBuffer, folder, 'image', 'jpg');
      }
      throw err;
    }
  }

  /**
   * Upload a raw document (e.g. PDF CV or certificate) to Cloudinary,
   * or persist to local disk storage when external cloud storage is not configured.
   */
  async uploadPdf(
    fileBuffer: Buffer,
    folder: string,
    publicId?: string,
  ): Promise<CloudinaryUploadResult> {
    if (config.NODE_ENV !== 'test' && !this.isCloudinaryConfigured()) {
      return await this.saveToLocalDisk(fileBuffer, folder, 'raw', 'pdf');
    }

    const options: UploadApiOptions = {
      folder,
      resource_type: 'raw',
    };

    if (publicId) {
      options.public_id = publicId;
    }

    try {
      return await this.uploadFromBuffer(fileBuffer, options);
    } catch (err) {
      if (config.NODE_ENV === 'development') {
        logger.warn('Cloudinary PDF upload failed in development mode, falling back to local storage:', err);
        return await this.saveToLocalDisk(fileBuffer, folder, 'raw', 'pdf');
      }
      throw err;
    }
  }

  /**
   * Delete a file from local storage or Cloudinary by its publicId
   */
  async deleteFile(
    publicId: string,
    resourceType: 'image' | 'raw' | 'video' = 'image',
  ): Promise<CloudinaryDeleteResult> {
    if (publicId.startsWith('local_')) {
      return { result: 'ok' };
    }

    if (publicId.startsWith('local:')) {
      const relativePath = publicId.slice('local:'.length).replace(/^\/+/, '');
      const fullPath = path.resolve(LOCAL_UPLOADS_DIR, relativePath);
      if (fullPath.startsWith(LOCAL_UPLOADS_DIR)) {
        try {
          await fs.promises.unlink(fullPath);
        } catch (err: unknown) {
          if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
            logger.warn(`Could not delete local upload (${relativePath}):`, err);
          }
        }
      }
      return { result: 'ok' };
    }

    try {
      const result = await cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType,
      });
      return result;
    } catch (error) {
      logger.error(`Error deleting Cloudinary file (${publicId}):`, error);
      throw error;
    }
  }
}

export const cloudinaryService = new CloudinaryService();
export default cloudinaryService;
