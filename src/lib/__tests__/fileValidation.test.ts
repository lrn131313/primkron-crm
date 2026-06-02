import { describe, expect, it, vi } from 'vitest';
import { validateFileMagicBytes } from '@/lib/fileValidation';

function createMockFile(bytes: number[], name: string, type: string): File {
  const uint8 = new Uint8Array(bytes);
  const file = new File([uint8], name, { type });

  // jsdom's Blob.slice().arrayBuffer() is not implemented, so we mock it
  const originalSlice = file.slice.bind(file);
  vi.spyOn(file, 'slice').mockImplementation((start, end, contentType) => {
    const sliced = originalSlice(start, end, contentType);
    sliced.arrayBuffer = () => Promise.resolve(uint8.slice(start ?? 0, end ?? uint8.length).buffer);
    return sliced;
  });

  return file;
}

describe('validateFileMagicBytes', () => {
  it('returns true for valid JPEG (FF D8 FF)', async () => {
    const file = createMockFile(
      [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x00, 0x00, 0x00],
      'photo.jpg',
      'image/jpeg'
    );
    expect(await validateFileMagicBytes(file)).toBe(true);
  });

  it('returns true for valid PNG (89 50 4E 47)', async () => {
    const file = createMockFile(
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      'image.png',
      'image/png'
    );
    expect(await validateFileMagicBytes(file)).toBe(true);
  });

  it('returns true for valid PDF (25 50 44 46)', async () => {
    const file = createMockFile(
      [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34],
      'doc.pdf',
      'application/pdf'
    );
    expect(await validateFileMagicBytes(file)).toBe(true);
  });

  it('returns true for valid WebP (RIFF....WEBP)', async () => {
    const file = createMockFile(
      [0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50],
      'image.webp',
      'image/webp'
    );
    expect(await validateFileMagicBytes(file)).toBe(true);
  });

  it('returns false for RIFF container that is NOT WebP (e.g. WAV/AVI relabeled)', async () => {
    // RIFF prefix but "WAVE" fourcc — must be rejected now that we check bytes 8..11.
    const file = createMockFile(
      [0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45],
      'fake.webp',
      'image/webp'
    );
    expect(await validateFileMagicBytes(file)).toBe(false);
  });

  it('returns true for valid AVIF (ftyp + avif brand)', async () => {
    const file = createMockFile(
      [0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66],
      'image.avif',
      'image/avif'
    );
    expect(await validateFileMagicBytes(file)).toBe(true);
  });

  it('returns true for valid AVIF image sequence (ftyp + avis brand)', async () => {
    const file = createMockFile(
      [0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x73],
      'seq.avif',
      'image/avif'
    );
    expect(await validateFileMagicBytes(file)).toBe(true);
  });

  it('returns false for fake AVIF (no ftyp box)', async () => {
    const file = createMockFile(
      [0x00, 0x00, 0x00, 0x20, 0x00, 0x00, 0x00, 0x00, 0x61, 0x76, 0x69, 0x66],
      'fake.avif',
      'image/avif'
    );
    expect(await validateFileMagicBytes(file)).toBe(false);
  });

  it('returns true for valid GIF (47 49 46 38 — GIF89a)', async () => {
    const file = createMockFile(
      [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x00, 0x00],
      'anim.gif',
      'image/gif'
    );
    expect(await validateFileMagicBytes(file)).toBe(true);
  });

  it('returns false for fake GIF (wrong magic bytes) — regression guard', async () => {
    const file = createMockFile(
      [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
      'fake.gif',
      'image/gif'
    );
    expect(await validateFileMagicBytes(file)).toBe(false);
  });

  it('returns false for invalid JPEG (wrong magic bytes)', async () => {
    const file = createMockFile(
      [0x89, 0x50, 0x4e, 0x47, 0x00, 0x00, 0x00, 0x00],
      'fake.jpg',
      'image/jpeg'
    );
    expect(await validateFileMagicBytes(file)).toBe(false);
  });

  it('returns false for invalid PNG (wrong magic bytes)', async () => {
    const file = createMockFile(
      [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x00, 0x00, 0x00],
      'fake.png',
      'image/png'
    );
    expect(await validateFileMagicBytes(file)).toBe(false);
  });

  it('returns false for invalid PDF (wrong magic bytes)', async () => {
    const file = createMockFile(
      [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
      'fake.pdf',
      'application/pdf'
    );
    expect(await validateFileMagicBytes(file)).toBe(false);
  });

  it('returns true for unknown file type (skips validation)', async () => {
    const file = createMockFile([0x00, 0x00, 0x00, 0x00], 'data.csv', 'text/csv');
    expect(await validateFileMagicBytes(file)).toBe(true);
  });

  it('returns true for application/octet-stream (unknown type)', async () => {
    const file = createMockFile([0x00, 0x00, 0x00, 0x00], 'file.bin', 'application/octet-stream');
    expect(await validateFileMagicBytes(file)).toBe(true);
  });
});
