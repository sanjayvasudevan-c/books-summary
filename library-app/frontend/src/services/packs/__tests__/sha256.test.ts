import { createHash } from 'crypto';
import { sha256Hex } from '../sha256';

const ref = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

describe('sha256Hex', () => {
  it('matches known vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it('matches node crypto for unicode and a 1 MB string', () => {
    const uni = 'Álgebra – 数学 \u{1F4DA} naïve';
    expect(sha256Hex(uni)).toBe(ref(uni));
    const big = 'x'.repeat(1_000_000);
    expect(sha256Hex(big)).toBe(ref(big));
    const edge = 'a'.repeat(55) + 'b'.repeat(64) + 'c'.repeat(119);
    expect(sha256Hex(edge)).toBe(ref(edge));
  });
});
