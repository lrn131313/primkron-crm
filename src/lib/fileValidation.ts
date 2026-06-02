// A byte rule = expected bytes at a given offset. A file matches a MIME type if
// ANY of its alternatives match, where an alternative is a set of rules that must
// ALL hold. Offsets matter: webp's fourcc and avif's brand live past byte 0, so a
// naive byte-0 prefix can't tell webp from wav/avi or detect avif at all.
type ByteRule = { at: number; bytes: number[] };

const MAGIC_BYTES: Record<string, ByteRule[][]> = {
  'image/jpeg': [[{ at: 0, bytes: [0xff, 0xd8, 0xff] }]],
  'image/png': [[{ at: 0, bytes: [0x89, 0x50, 0x4e, 0x47] }]],
  // RIFF container (0..3) + "WEBP" fourcc (8..11). RIFF alone also matches WAV/AVI.
  'image/webp': [
    [
      { at: 0, bytes: [0x52, 0x49, 0x46, 0x46] },
      { at: 8, bytes: [0x57, 0x45, 0x42, 0x50] },
    ],
  ],
  // "GIF8" — shared prefix of GIF87a/GIF89a.
  'image/gif': [[{ at: 0, bytes: [0x47, 0x49, 0x46, 0x38] }]],
  // ISOBMFF: "ftyp" box (4..7) + major brand (8..11) = "avif" (still image) or
  // "avis" (image sequence). The leading 4 bytes are the box size (variable).
  'image/avif': [
    [
      { at: 4, bytes: [0x66, 0x74, 0x79, 0x70] },
      { at: 8, bytes: [0x61, 0x76, 0x69, 0x66] },
    ],
    [
      { at: 4, bytes: [0x66, 0x74, 0x79, 0x70] },
      { at: 8, bytes: [0x61, 0x76, 0x69, 0x73] },
    ],
  ],
  'application/pdf': [[{ at: 0, bytes: [0x25, 0x50, 0x44, 0x46] }]],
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
  const alternatives = MAGIC_BYTES[file.type];
  if (!alternatives) return true; // unknown type — not our gate

  // 12 bytes covers every signature above (avif brand ends at byte 11).
  const buffer = await readBlobAsArrayBuffer(file.slice(0, 12));
  const bytes = new Uint8Array(buffer);

  return alternatives.some((rules) =>
    rules.every((rule) => rule.bytes.every((byte, i) => bytes[rule.at + i] === byte))
  );
}
