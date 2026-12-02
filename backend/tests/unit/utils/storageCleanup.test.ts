import cloudinaryService from '../../../src/services/cloudinary.service';
import r2Service from '../../../src/services/r2.service';
import {
  extractPublicId,
  deleteAssetByUrl,
  deleteAssetByPublicIdOrUrl,
} from '../../../src/utils/storageCleanup';

describe('storageCleanup Utility', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('extractPublicId', () => {
    it('should extract Cloudinary publicId without version or extension', () => {
      const url = 'https://res.cloudinary.com/demo/image/upload/v12345/portfolio/projects/sample.webp';
      expect(extractPublicId(url)).toBe('portfolio/projects/sample');
    });

    it('should return null for non-Cloudinary or empty URLs', () => {
      expect(extractPublicId('/api/v1/uploads/portfolio/projects/sample.webp')).toBeNull();
      expect(extractPublicId('')).toBeNull();
    });
  });

  describe('deleteAssetByUrl', () => {
    it('should delete local upload paths via local: key even when R2 is available', async () => {
      jest.spyOn(r2Service, 'isAvailable').mockReturnValue(true);
      const r2DeleteSpy = jest.spyOn(r2Service, 'deleteFile').mockResolvedValue({ result: 'ok' });
      const cloudDeleteSpy = jest
        .spyOn(cloudinaryService, 'deleteFile')
        .mockResolvedValue({ result: 'ok' });

      await deleteAssetByUrl('/api/v1/uploads/portfolio/projects/old.webp');

      expect(cloudDeleteSpy).toHaveBeenCalledWith('local:portfolio/projects/old.webp');
      expect(r2DeleteSpy).not.toHaveBeenCalled();
    });

    it('should delete Cloudinary URLs via extracted publicId', async () => {
      jest.spyOn(r2Service, 'isAvailable').mockReturnValue(false);
      const cloudDeleteSpy = jest
        .spyOn(cloudinaryService, 'deleteFile')
        .mockResolvedValue({ result: 'ok' });

      await deleteAssetByUrl(
        'https://res.cloudinary.com/demo/image/upload/v99/portfolio/certifications/cert.png',
      );

      expect(cloudDeleteSpy).toHaveBeenCalledWith('portfolio/certifications/cert');
    });
  });

  describe('deleteAssetByPublicIdOrUrl', () => {
    it('should delete local: publicIds via cloudinaryService instead of R2 even when R2 is active', async () => {
      jest.spyOn(r2Service, 'isAvailable').mockReturnValue(true);
      const r2DeleteSpy = jest.spyOn(r2Service, 'deleteFile').mockResolvedValue({ result: 'ok' });
      const cloudDeleteSpy = jest
        .spyOn(cloudinaryService, 'deleteFile')
        .mockResolvedValue({ result: 'ok' });

      await deleteAssetByPublicIdOrUrl(
        'local:portfolio/cv/my_cv.pdf',
        '/api/v1/uploads/portfolio/cv/my_cv.pdf',
        'raw',
      );

      expect(cloudDeleteSpy).toHaveBeenCalledWith('local:portfolio/cv/my_cv.pdf', 'raw');
      expect(r2DeleteSpy).not.toHaveBeenCalled();
    });

    it('should route slash-delimited non-local publicIds to R2 when R2 is available', async () => {
      jest.spyOn(r2Service, 'isAvailable').mockReturnValue(true);
      const r2DeleteSpy = jest.spyOn(r2Service, 'deleteFile').mockResolvedValue({ result: 'ok' });
      const cloudDeleteSpy = jest
        .spyOn(cloudinaryService, 'deleteFile')
        .mockResolvedValue({ result: 'ok' });

      await deleteAssetByPublicIdOrUrl(
        'portfolio/media/hero.webp',
        'https://pub-123.r2.dev/portfolio/media/hero.webp',
        'image',
      );

      expect(r2DeleteSpy).toHaveBeenCalledWith('portfolio/media/hero.webp');
      expect(cloudDeleteSpy).not.toHaveBeenCalled();
    });

    it('should fall back to cloudinaryService with resourceType when R2 is unavailable', async () => {
      jest.spyOn(r2Service, 'isAvailable').mockReturnValue(false);
      const cloudDeleteSpy = jest
        .spyOn(cloudinaryService, 'deleteFile')
        .mockResolvedValue({ result: 'ok' });

      await deleteAssetByPublicIdOrUrl(
        'portfolio/cv/my_cv',
        'https://res.cloudinary.com/demo/raw/upload/portfolio/cv/my_cv.pdf',
        'raw',
      );

      expect(cloudDeleteSpy).toHaveBeenCalledWith('portfolio/cv/my_cv', 'raw');
    });
  });
});
