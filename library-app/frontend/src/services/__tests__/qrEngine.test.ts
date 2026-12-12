import jsQR from 'jsqr';
import { generateQRCode, QRCodeMatrix } from '../qrEngine';

function decode(m: QRCodeMatrix, scale = 4, quiet = 4): string | undefined {
  const dim = (m.size + quiet * 2) * scale;
  const data = new Uint8ClampedArray(dim * dim * 4).fill(255);
  for (let y = 0; y < dim; y++)
    for (let x = 0; x < dim; x++) {
      const my = Math.floor(y / scale) - quiet;
      const mx = Math.floor(x / scale) - quiet;
      if (my >= 0 && mx >= 0 && my < m.size && mx < m.size && m.modules[my][mx]) {
        const o = (y * dim + x) * 4;
        data[o] = data[o + 1] = data[o + 2] = 0;
      }
    }
  return jsQR(data, dim, dim)?.data;
}

function finderOk(m: QRCodeMatrix, r0: number, c0: number): boolean {
  for (let r = 0; r < 7; r++)
    for (let c = 0; c < 7; c++) {
      const ring = r === 0 || r === 6 || c === 0 || c === 6;
      const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      if (m.modules[r0 + r][c0 + c] !== (ring || core)) return false;
    }
  return true;
}

describe('generateQRCode', () => {
  it('uses version 1 (21) for short ids and square modules', () => {
    const m = generateQRCode('LIB1:CS01-1');
    expect(m.size).toBe(21);
    expect(m.modules).toHaveLength(21);
    m.modules.forEach((row) => expect(row).toHaveLength(21));
  });
  it('has finder patterns at three corners', () => {
    const m = generateQRCode('LIB1:CS01-1');
    expect(finderOk(m, 0, 0)).toBe(true);
    expect(finderOk(m, 0, m.size - 7)).toBe(true);
    expect(finderOk(m, m.size - 7, 0)).toBe(true);
  });
  it('round-trips a copy id (version 1)', () => {
    expect(decode(generateQRCode('LIB1:CS01-1'))).toBe('LIB1:CS01-1');
  });
  it('round-trips a 20 char string (version 2, size 25)', () => {
    const t = 'LIB1:CS01-1234567890';
    const m = generateQRCode(t);
    expect(m.size).toBe(25);
    expect(decode(m)).toBe(t);
  });
  it('round-trips a 40 char string (version 3, size 29)', () => {
    const t = 'LIB1:CS01-1-abcdefghijklmnopqrstuvwxyzAB';
    expect(t).toHaveLength(40);
    const m = generateQRCode(t);
    expect(m.size).toBe(29);
    expect(decode(m)).toBe(t);
  });
  it('beyond version 3 capacity (42 bytes) it does not throw and stays version 3', () => {
    const m = generateQRCode('x'.repeat(60));
    expect(m.size).toBe(29);
  });
});

describe('accession payloads', () => {
  it.each([1, 99, 4096, 19903, 22920])('LIB1:ACC-%i is version 1 and round-trips', (n) => {
    const t = `LIB1:ACC-${n}`;
    const m = generateQRCode(t);
    expect(m.size).toBe(21);
    expect(decode(m)).toBe(t);
  });
});
