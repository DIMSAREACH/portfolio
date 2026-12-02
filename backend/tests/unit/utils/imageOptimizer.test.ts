import sharp from 'sharp';
import { optimizeImageBuffer } from '../../../src/utils/imageOptimizer';

describe('imageOptimizer Utility', () => {
  it('should convert oversized PNG images to WebP capped at maxWidth', async () => {
    const oversizedPng = await sharp({
      create: {
        width: 2400,
        height: 1200,
        channels: 4,
        background: { r: 25, g: 100, b: 200, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const result = await optimizeImageBuffer(oversizedPng);
    expect(result.optimized).toBe(true);

    const metadata = await sharp(result.buffer).metadata();
    expect(metadata.format).toBe('webp');
    expect(metadata.width).toBe(1920);
    expect(metadata.height).toBe(960);
  });

  it('should fall back to the original buffer when input is not a valid image', async () => {
    const invalidBuffer = Buffer.from('not-an-image-buffer');

    const result = await optimizeImageBuffer(invalidBuffer);

    expect(result.optimized).toBe(false);
    expect(result.buffer).toBe(invalidBuffer);
  });
});
