import { generateNextBookId, copyIdFromAccNo, parseCopyId, qrPayloadForCopy } from '../bookId';
import parity from '../../../../seed/fixtures/catalog-parity.json';
import { Book } from '../../types';

const b = (id: string) => ({ id } as unknown as Book);

describe('generateNextBookId', () => {
  it('starts at 1 for an empty shelf (format LIB1:<DEPT><NN>-<n>)', () => {
    expect(generateNextBookId([], 'SH-CS-1')).toBe('LIB1:CS01-1');
  });
  it('continues after the highest existing copy', () => {
    expect(generateNextBookId([b('LIB1:EE02-1'), b('LIB1:EE02-4')], 'SH-EE-2')).toBe('LIB1:EE02-5');
  });
  it('is monotonic within a session even if copies are deleted', () => {
    expect(generateNextBookId([], 'SH-ME-3')).toBe('LIB1:ME03-1');
    expect(generateNextBookId([], 'SH-ME-3')).toBe('LIB1:ME03-2');
  });
  it('pads shelf number to two digits and leaves ids of other shelves alone', () => {
    expect(generateNextBookId([b('LIB1:CS01-7')], 'SH-CS-10')).toBe('LIB1:CS10-1');
  });
});

describe('copyIdFromAccNo / parseCopyId', () => {
  it('matches the shared parity fixture', () => {
    for (const [acc, id] of parity.copyIds as [number, string][]) expect(copyIdFromAccNo(acc)).toBe(id);
  });
  it.each([
    ['LIB1:ACC-19903', 19903],
    [' lib1:acc-19903 ', 19903],
    ['ACC-19903', 19903],
    ['19903', 19903],
    ['{"id":"LIB1:ACC-5"}', 5]
  ])('accepts %j as an accession', (raw, acc) => {
    expect(parseCopyId(raw)).toEqual({ kind: 'accession', accNo: acc, copyId: `LIB1:ACC-${acc}` });
  });
  it('keeps accepting demo ids as legacy', () => {
    expect(parseCopyId('LIB1:CS01-1')).toEqual({ kind: 'legacy', copyId: 'LIB1:CS01-1' });
    expect(parseCopyId('lib1:cs01-1')).toEqual({ kind: 'legacy', copyId: 'LIB1:CS01-1' });
  });
  it.each(['', 'LIB1:ACC-', 'LIB1:ACC-abc', 'LIB1:ACC-0', 'LIB1:ACC--3', 'LIB1:ACC-1.5', 'hello', 'x'.repeat(500), '{bad json', '{"id":5}'])(
    'rejects %j without throwing',
    (raw) => {
      expect(parseCopyId(raw)).toBeNull();
    }
  );
  it('payload is the copy id', () => {
    expect(qrPayloadForCopy('LIB1:ACC-7')).toBe('LIB1:ACC-7');
  });
});
