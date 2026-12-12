import { generateNextBookId } from '../bookId';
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
