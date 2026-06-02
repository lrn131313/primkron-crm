const MAGIC_BYTES: Record<string, number[][]> = {
  'image/jpeg': [[0xff, 0xd8, 0xff]],
  'image/png': [[0x89, 0x50, 0x4e, 0x47]],
  'image/webp': [[0x52, 0x49, 0x46, 0x46]],
  // "GIF8" — shared prefix of GIF87a/GIF89a. Without this, image/gif fell through
  // the early-return below and skipped byte validation entirely.
  'image/gif': [[0x47, 0x49, 0x46, 0x38]],
  'application/pdf': [[0x25, 0x50, 0x44, 0x46]],
};

async function readBlobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  // Fallback for environments where Blob.arrayBuffer() is not available (e.g., jsdom)
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

export async function validateFileMagicBytes(file: File): Promise<boolean> {
  const allowedTypes = Object.keys(MAGIC_BYTES);
  if (!allowedTypes.includes(file.type)) return true;

  const buffer = await readBlobAsArrayBuffer(file.slice(0, 8));
  const bytes = new Uint8Array(buffer);
  const signatures = MAGIC_BYTES[file.type];

  return signatures.some((sig) => sig.every((byte, i) => bytes[i] === byte));
}
