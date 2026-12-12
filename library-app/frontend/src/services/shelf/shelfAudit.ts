import { collection, doc, getDocs, limit, orderBy, query, where, writeBatch } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { Book, Slot } from '../../types';
import { parseCopyId } from '../../utils/bookId';
import { confirmPlacement } from './shelfRepository';

export interface AuditDiff {
  present: string[];
  missing: string[];
  extra: string[];
  invalid: string[];
  duplicates: string[];
}

export interface AuditResult {
  seen: number;
  moved: string[];
  failed: { id: string; reason: string }[];
}

const SLOT_LIMIT = 50;
const BATCH = 400;

/** Compares what the records say is in a slot with what was scanned on the shelf. Present and missing follow the record order, extras the scan order. */
export function diffAudit(expected: { id: string; title: string }[], scanned: string[]): AuditDiff {
  const expectedIds = new Set(expected.map((e) => e.id));
  const seen = new Set<string>();
  const out: AuditDiff = { present: [], missing: [], extra: [], invalid: [], duplicates: [] };
  for (const raw of scanned) {
    const parsed = parseCopyId(raw);
    if (!parsed) {
      out.invalid.push(raw);
      continue;
    }
    const id = parsed.copyId;
    if (seen.has(id)) {
      if (!out.duplicates.includes(id)) out.duplicates.push(id);
      continue;
    }
    seen.add(id);
    if (!expectedIds.has(id)) out.extra.push(id);
  }
  out.present = expected.map((e) => e.id).filter((id) => seen.has(id));
  out.missing = expected.map((e) => e.id).filter((id) => !seen.has(id));
  return out;
}

/** One limited read: the copies the records place in this slot (a slot holds at most 35). */
export async function loadSlotCopies(slot: Slot): Promise<Book[]> {
  const snap = await getDocs(
    query(
      collection(db, 'books'),
      where('loc.shelfId', '==', slot.shelfId),
      where('loc.bay', '==', slot.bay),
      where('loc.row', '==', slot.row),
      orderBy('accNo'),
      limit(SLOT_LIMIT)
    )
  );
  return snap.docs.map((d) => ({ ...(d.data() as Book), id: d.id }));
}

/** Saves an audit: present copies get `lastSeenAt`; extras the librarian chose are moved here (source 'audit'). */
export async function commitAudit(slot: Slot, diff: AuditDiff, opts: { moveExtras: string[]; now?: string }): Promise<AuditResult> {
  const now = opts.now ?? new Date().toISOString();
  for (let i = 0; i < diff.present.length; i += BATCH) {
    const batch = writeBatch(db);
    diff.present.slice(i, i + BATCH).forEach((id) => batch.update(doc(db, 'books', id), { lastSeenAt: now }));
    await batch.commit();
  }
  const moved: string[] = [];
  const failed: { id: string; reason: string }[] = [];
  for (const id of opts.moveExtras.filter((x) => diff.extra.includes(x))) {
    try {
      await confirmPlacement({ copyId: id, slot, reason: 'audit', now });
      moved.push(id);
    } catch (e) {
      failed.push({ id, reason: (e as Error).message });
    }
  }
  return { seen: diff.present.length, moved, failed };
}
