import defaultLayout from '../../assets/data/layout.json';
import { LayoutConfig, ShelfItem, Slot } from '../types';

/**
 * Resolves an internal shelfId (e.g. "SH-CS-1") to its human-readable name
 * (e.g. "North Shelf 1").
 */
export function getReadableShelfName(
  shelfId?: string,
  layout?: LayoutConfig | null
): string {
  if (!shelfId) return 'Unknown Shelf';
  const items = layout?.items || (defaultLayout as LayoutConfig).items;
  const match = items.find(
    (it): it is ShelfItem =>
      it.type === 'shelf' && (it.shelfId === shelfId || it.id === shelfId)
  );
  return match?.title || match?.aisle || shelfId;
}

/**
 * Formats a shelf + row into a librarian/student-friendly location label:
 * e.g. "North Shelf 1 - Row 1".
 */
export function formatShelfAndRow(
  shelfId?: string,
  row?: number,
  layout?: LayoutConfig | null
): string {
  const shelfName = getReadableShelfName(shelfId, layout);
  if (typeof row === 'number' && row > 0) {
    return `${shelfName} - Row ${row}`;
  }
  return shelfName;
}

/** "North Shelf 1 · Bay 4 · Row 2" */
export function formatSlot(slot: Slot, layout?: LayoutConfig | null): string {
  return `${getReadableShelfName(slot.shelfId, layout)} · Bay ${slot.bay} · Row ${slot.row}`;
}
