import { Slot } from '../../types';

export type SlotKey = `${string}:B${number}:R${number}`;
export type RuleId = 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6' | 'R7' | 'R8';
export type LocSource = 'seed' | 'suggest' | 'override' | 'audit' | 'manual';
export type PlacementReason = 'seed' | 'reshelve' | 'add' | 'move' | 'audit';

export interface CallRange {
  shelfId: string;
  bay: number;
  from: string;
  to: string;
}

export interface ShelfGeom {
  shelfId: string;
  label: string;
  order: number;
  bays: number;
  rows: number;
  slotCapacity: number;
  mapItemId?: string;
  zoneDepts: string[];
  /** key 'B03R2' */
  slots: Record<string, { cap: number; used: number }>;
}

export interface ShelfRules {
  v: number;
  deptDefault: Record<string, string[]>;
  callRanges: CallRange[];
  referencePolicy: 'ref_shelf' | 'top_row_same_bay';
  referenceShelf: string;
  referenceRow: number;
  fillTarget: number;
  nearFull: number;
  bulkCopyThreshold: number;
  textbookBank: { enabled: boolean; shelfId: string | null };
}

export interface TitleMemory {
  home?: Slot;
  /** historical placements per slot (top 5) */
  counts: Record<string, number>;
  /** copies currently assigned per slot */
  current: Record<string, number>;
  lastAt?: string;
}

export interface Neighbour {
  callNoClean: string;
  title: string;
  slot: Slot;
}

/** dept -> `${shelfId}:B${bay}` -> count */
export type DeptModel = Record<string, Record<string, number>>;

export interface AllocInput {
  copyId: string;
  titleId?: string;
  callNoClean?: string | null;
  primaryDept?: string;
  hintShelfId?: string;
  resourceType: 'issuable' | 'reference';
  currentLoc?: (Slot & { confirmedAt?: string }) | null;
}

export interface AllocCtx {
  rules: ShelfRules;
  shelves: Record<string, ShelfGeom>;
  titleMemory?: TitleMemory | null;
  neighbours: Neighbour[];
  deptModel: DeptModel;
}

export interface Candidate {
  slot: Slot;
  rule: RuleId;
  score: number;
  reason: string;
  free: number;
}

export interface Suggestion {
  best: Candidate;
  alternatives: Candidate[];
  reasons: string[];
}

export interface LocationEvent {
  copyId: string;
  titleId?: string;
  callNo?: string;
  dept?: string;
  from: Slot | null;
  to: Slot;
  reason: PlacementReason;
  suggested?: { slot: Slot; rule: RuleId; score: number };
  accepted: boolean;
  overrideNote?: string;
  actorUid: string;
  at: string;
}

export interface ReshelveTask {
  id: string;
  copyId: string;
  titleId?: string;
  title: string;
  status: 'pending' | 'done' | 'skipped';
  suggestion: Suggestion;
  createdAt: string;
  doneAt?: string;
  doneBy?: string;
  finalSlot?: Slot;
}

export interface RangeSuggestion {
  id: string;
  rangeIndex: number;
  from: { shelfId: string; bay: number; fromCall: string; toCall: string };
  to: { shelfId: string; bay: number };
  count: number;
  status: 'open' | 'applied' | 'dismissed';
  text: string;
}

export interface SetupSummary {
  shelves: { id: string; label: string; bays: number; rows: number; slotCapacity: number; placed: number; capacity: number; fillPct: number }[];
  suggestions: RangeSuggestion[];
  lastRun: { id: string; createdAt?: string; status?: string; copies?: number } | null;
}
