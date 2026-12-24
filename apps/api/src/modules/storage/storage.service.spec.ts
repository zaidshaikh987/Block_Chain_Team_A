import { describe, expect, it } from 'vitest';
import { detectImageMime } from './storage.service';

describe('detectImageMime', () => {
  it('detects PNG, JPEG, and WebP from magic bytes and rejects invalid payloads', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(detectImageMime(png)).toEqual({ mime: 'image/png', ext: 'png' });

    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(detectImageMime(jpg)).toEqual({ mime: 'image/jpeg', ext: 'jpg' });

    const webp = Buffer.concat([
      Buffer.from('RIFF', 'ascii'),
      Buffer.from([0, 0, 0, 0]),
      Buffer.from('WEBP', 'ascii'),
    ]);
    expect(detectImageMime(webp)).toEqual({ mime: 'image/webp', ext: 'webp' });

    expect(detectImageMime(Buffer.from('not an image at all'))).toBeNull();
    expect(detectImageMime(Buffer.from([1, 2, 3]))).toBeNull();
  });
});
