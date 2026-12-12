import { Book, BookPageQuery, Page } from '../../types';
import { copyIdFromAccNo } from '../../utils/bookId';
import { generateQRCode } from '../qrEngine';

export interface LabelItem {
  copyId: string;
  accNo: number;
  title: string;
  callNo?: string;
}

export type LabelSelection = { accFrom: number; accTo: number } | { department: string; limit?: number };

const PER_PAGE = 24;
const QUIET = 2;

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function qrSvg(text: string): string {
  const m = generateQRCode(text);
  const dim = m.size + QUIET * 2;
  let d = '';
  for (let y = 0; y < m.size; y++)
    for (let x = 0; x < m.size; x++) if (m.modules[y][x]) d += `M${x + QUIET} ${y + QUIET}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

const CSS = `@page { size: A4; margin: 8mm }
*{box-sizing:border-box}
body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#000}
.page{display:grid;grid-template-columns:repeat(3,63.5mm);grid-auto-rows:33.9mm;page-break-after:always;break-after:page}
.page:last-child{page-break-after:auto;break-after:auto}
.label{display:flex;align-items:center;gap:2mm;padding:2mm 3mm;overflow:hidden;border:0.1mm dashed #ccc}
.label svg{width:24mm;height:24mm;flex:none}
.txt{min-width:0;font-size:8pt;line-height:1.2}
.acc{font-weight:700;font-size:10pt;margin-bottom:1mm}
.ttl{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.call{margin-top:1mm;color:#333}`;

export function buildLabelSheetHtml(items: LabelItem[], opts: { perPage?: number } = {}): string {
  const per = opts.perPage ?? PER_PAGE;
  const pages: string[] = [];
  for (let i = 0; i < items.length; i += per) {
    const cells = items
      .slice(i, i + per)
      .map(
        (it) =>
          `<div class="label" data-acc="${it.accNo}">${qrSvg(it.copyId)}<div class="txt"><div class="acc">Acc. ${it.accNo}</div><div class="ttl">${esc(it.title)}</div>${it.callNo ? `<div class="call">${esc(it.callNo)}</div>` : ''}</div></div>`
      )
      .join('');
    pages.push(`<div class="page">${cells}</div>`);
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>QR labels</title><style>${CSS}</style></head><body>${pages.join('')}</body></html>`;
}

const PAGE_SIZE = 50;

export async function selectLabelItems(
  repo: { getBooksPage(q: BookPageQuery): Promise<Page<Book>> },
  sel: LabelSelection,
  cap = 480
): Promise<{ items: LabelItem[]; truncated: boolean }> {
  const base: BookPageQuery =
    'department' in sel ? { department: sel.department } : { accFrom: sel.accFrom, accTo: sel.accTo };
  if ('accFrom' in sel && sel.accFrom > sel.accTo) return { items: [], truncated: false };
  const max = 'department' in sel ? Math.min(cap, sel.limit ?? cap) : cap;
  const items: LabelItem[] = [];
  let after: number | null = null;
  for (;;) {
    const page = await repo.getBooksPage({ ...base, limit: Math.min(PAGE_SIZE, max - items.length + 1), after });
    for (const b of page.items) {
      if (items.length >= max) return { items, truncated: true };
      if (b.accNo == null) continue;
      items.push({ copyId: b.id || copyIdFromAccNo(b.accNo), accNo: b.accNo, title: b.title, callNo: b.callNo });
    }
    if (page.next == null) return { items, truncated: false };
    if (items.length >= max) return { items, truncated: true };
    after = page.next;
  }
}
