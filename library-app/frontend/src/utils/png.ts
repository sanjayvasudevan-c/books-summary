import { QRCodeMatrix } from '../services/qrEngine';

// Pure TypeScript CRC32 + Adler32 + Uncompressed PNG encoder for QR Matrix -> Real PNG file
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(4 + 4 + data.length + 4);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) chunk[4 + i] = type.charCodeAt(i);
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return chunk;
}

export function uint8ToBase64(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += chars[(triple >> 18) & 63];
    out += chars[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? chars[(triple >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? chars[triple & 63] : '=';
  }
  return out;
}

export function encodeQrMatrixToPngBytes(matrix: QRCodeMatrix, scale = 12, quiet = 4): Uint8Array {
  const modulesTotal = matrix.size + quiet * 2;
  const imgSize = modulesTotal * scale;
  const rowStride = 1 + imgSize; // filter byte + 8-bit grayscale pixels
  const raw = new Uint8Array(rowStride * imgSize);

  for (let y = 0; y < imgSize; y++) {
    const rowOffset = y * rowStride;
    raw[rowOffset] = 0; // filter type 0
    const modY = Math.floor(y / scale) - quiet;
    for (let x = 0; x < imgSize; x++) {
      const modX = Math.floor(x / scale) - quiet;
      const isDark =
        modY >= 0 &&
        modY < matrix.size &&
        modX >= 0 &&
        modX < matrix.size &&
        matrix.modules[modY][modX];
      raw[rowOffset + 1 + x] = isDark ? 15 : 255;
    }
  }

  // Zlib stream using uncompressed DEFLATE stored blocks (max 65535 bytes each)
  const blocks: Uint8Array[] = [];
  for (let offset = 0; offset < raw.length; offset += 65535) {
    const slice = raw.subarray(offset, Math.min(offset + 65535, raw.length));
    const isFinal = offset + 65535 >= raw.length ? 1 : 0;
    const block = new Uint8Array(5 + slice.length);
    block[0] = isFinal;
    block[1] = slice.length & 0xff;
    block[2] = (slice.length >> 8) & 0xff;
    const nlen = (~slice.length) & 0xffff;
    block[3] = nlen & 0xff;
    block[4] = (nlen >> 8) & 0xff;
    block.set(slice, 5);
    blocks.push(block);
  }

  const zlibLen = 2 + blocks.reduce((s, b) => s + b.length, 0) + 4;
  const zlib = new Uint8Array(zlibLen);
  zlib[0] = 0x78;
  zlib[1] = 0x01;
  let pos = 2;
  for (const b of blocks) {
    zlib.set(b, pos);
    pos += b.length;
  }
  new DataView(zlib.buffer).setUint32(pos, adler32(raw), false);

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, imgSize, false);
  ihdrView.setUint32(4, imgSize, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grayscale
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const cIHDR = makePngChunk('IHDR', ihdr);
  const cIDAT = makePngChunk('IDAT', zlib);
  const cIEND = makePngChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(sig.length + cIHDR.length + cIDAT.length + cIEND.length);
  let p = 0;
  png.set(sig, p);
  p += sig.length;
  png.set(cIHDR, p);
  p += cIHDR.length;
  png.set(cIDAT, p);
  p += cIDAT.length;
  png.set(cIEND, p);

  return png;
}
