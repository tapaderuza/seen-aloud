/** A small ZIP writer (files stored without compression), enough for a course package. */
export function zip(files: ReadonlyArray<{ name: string; data: Uint8Array }>): Blob {
  const parts: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (const { name, data } of files) {
    const path = new TextEncoder().encode(name);
    const crc = crc32(data);
    const head = (signature: number, extra: number[]) => {
      const bytes: number[] = [];
      const put = (v: number, n: number) => {
        for (let i = 0; i < n; i++) bytes.push((v >>> (8 * i)) & 255);
      };
      put(signature, 4);
      if (signature === 0x02014b50) put(20, 2);
      put(20, 2); // version
      put(0x0800, 2); // UTF-8 names
      put(0, 2); // stored
      put(0, 2);
      put(0x5a21, 2); // 2025-01-01: a fixed date, so the same project gives the same file
      put(crc, 4);
      put(data.length, 4);
      put(data.length, 4);
      put(path.length, 2);
      put(0, 2);
      if (signature === 0x02014b50) {
        put(0, 2);
        put(0, 2);
        put(0, 2);
        put(0, 4);
        put(extra[0], 4);
      }
      return Uint8Array.from([...bytes, ...path]);
    };
    const local = head(0x04034b50, []);
    directory.push(head(0x02014b50, [offset]));
    parts.push(local, data);
    offset += local.length + data.length;
  }
  const size = directory.reduce((n, d) => n + d.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, new Uint8Array(end.buffer)] as BlobPart[], { type: 'application/zip' });
}

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of data) c = TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
