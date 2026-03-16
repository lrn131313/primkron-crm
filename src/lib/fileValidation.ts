const MAGIC_BYTES: Record<string, number[][]> = {
  'image/jpeg': [[0xff, 0xd8, 0xff]],
  'image/png': [[0x89, 0x50, 0x4e, 0x47]],
  'image/webp': [[0x52, 0x49, 0x46, 0x46]],
  'application/pdf': [[0x25, 0x50, 0x44, 0x46]],
};

export async function validateFileMagicBytes(file: File): Promise<boolean> {
  const allowedTypes = Object.keys(MAGIC_BYTES);
  if (!allowedTypes.includes(file.type)) return true; // unknown type, skip validation

  const buffer = await file.slice(0, 8).arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const signatures = MAGIC_BYTES[file.type];

  return signatures.some((sig) => sig.every((byte, i) => bytes[i] === byte));
}
