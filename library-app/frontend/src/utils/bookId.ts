import { Book } from '../types';

// Monotonic per-prefix counter so deleted copy numbers are never reused within a session
const sessionHighWaterMark = new Map<string, number>();

function normalizeShelfPrefix(shelfId: string): string {
  const cleaned = shelfId.trim().toUpperCase().replace(/^SH-/, '');
  const parts = cleaned.split('-').filter(Boolean);

  if (parts.length === 2 && /^\d+$/.test(parts[1])) {
    const paddedNum = parts[1].padStart(2, '0');
    return `LIB1:${parts[0]}${paddedNum}`;
  }

  return `LIB1:${cleaned.replace(/-/g, '') || 'GEN01'}`;
}

/**
 * Generates a collision-safe Copy ID (e.g. "LIB1:CS01-5") matching catalog format,
 * scanning highest existing suffixes and enforcing monotonic sequence numbers.
 */
export function generateNextBookId(existingBooks: Book[], shelfId: string): string {
  const shelfPrefix = normalizeShelfPrefix(shelfId);
  let maxSeq = sessionHighWaterMark.get(shelfPrefix) || 0;

  for (const book of existingBooks) {
    if (book.id.toUpperCase().startsWith(shelfPrefix)) {
      const trailingMatch = book.id.match(/-(\d+)$/);
      if (trailingMatch) {
        const copyNum = parseInt(trailingMatch[1], 10);
        if (copyNum > maxSeq) {
          maxSeq = copyNum;
        }
      }
    }
  }

  const existingIds = new Set(existingBooks.map((b) => b.id.toUpperCase()));
  let nextNum = maxSeq + 1;
  let candidateId = `${shelfPrefix}-${nextNum}`;

  while (existingIds.has(candidateId.toUpperCase())) {
    nextNum += 1;
    candidateId = `${shelfPrefix}-${nextNum}`;
  }

  sessionHighWaterMark.set(shelfPrefix, nextNum);
  return candidateId;
}

const ACC_PREFIX = 'LIB1:ACC-';
const LEGACY_ID = /^LIB1:[A-Z]+\d+-\d+$/;

export type ParsedCopyId =
  | { kind: 'accession'; accNo: number; copyId: string }
  | { kind: 'legacy'; copyId: string };

/** Canonical copy id (= QR payload) for an accession number. */
export function copyIdFromAccNo(accNo: number): string {
  return `${ACC_PREFIX}${accNo}`;
}

export function qrPayloadForCopy(copyId: string): string {
  return copyId;
}

/**
 * Tolerant scan/typed-input parser: `LIB1:ACC-19903`, `acc-19903`, `19903` and a JSON `{"id": ...}` payload
 * give an accession; the old demo ids (`LIB1:CS01-1`) stay valid as `legacy`. Anything else is null; never throws.
 */
export function parseCopyId(raw: string): ParsedCopyId | null {
  if (typeof raw !== 'string') return null;
  let text = raw.trim();
  if (text.length === 0 || text.length > 120) return null;
  if (text.startsWith('{') && text.endsWith('}')) {
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed?.id !== 'string') return null;
      text = parsed.id.trim();
    } catch {
      return null;
    }
  }
  const upper = text.toUpperCase();
  const acc = /^(?:LIB1:)?(?:ACC-)?(\d{1,7})$/.exec(upper);
  if (acc && (acc[0].startsWith('LIB1:') || acc[0].startsWith('ACC-') || /^\d+$/.test(acc[0]))) {
    const accNo = parseInt(acc[1], 10);
    return accNo > 0 ? { kind: 'accession', accNo, copyId: copyIdFromAccNo(accNo) } : null;
  }
  if (LEGACY_ID.test(upper)) return { kind: 'legacy', copyId: upper };
  return null;
}
