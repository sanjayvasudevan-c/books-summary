import { crc32, adler32, encodeQrMatrixToPngBytes } from '../png';
import { generateQRCode } from '../../services/qrEngine';

const enc = (s: string) => new TextEncoder().encode(s);

describe('png helpers', () => {
  it('crc32 check value', () => expect(crc32(enc('123456789'))).toBe(0xcbf43926));
  it('adler32 check value', () => expect(adler32(enc('Wikipedia'))).toBe(0x11e60398));
  it('encodes a PNG with correct signature and IHDR size', () => {
    const m = generateQRCode('LIB1:CS01-1');
    const png = encodeQrMatrixToPngBytes(m, 4, 4);
    expect(Array.from(png.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const view = new DataView(png.buffer, png.byteOffset);
    const expected = (m.size + 8) * 4;
    expect(view.getUint32(16, false)).toBe(expected);
    expect(view.getUint32(20, false)).toBe(expected);
  });
});
