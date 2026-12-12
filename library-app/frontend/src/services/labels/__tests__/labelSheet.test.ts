import jsQR from 'jsqr';
import { buildLabelSheetHtml, LabelItem, selectLabelItems } from '../labelSheet';
import { Book, BookPageQuery, Page } from '../../../types';

const item = (n: number, title = `Title ${n}`): LabelItem => ({ copyId: `LIB1:ACC-${n}`, accNo: n, title, callNo: `QA ${n}` });
const items = (n: number) => Array.from({ length: n }, (_, i) => item(i + 1));

/** Decode the first QR svg found after `marker` by rasterising its path modules. */
function decodeAfter(html: string, marker: string): string | undefined {
  const at = html.indexOf(marker);
  const svg = html.slice(at, html.indexOf('</svg>', at));
  const vb = /viewBox="0 0 (\d+) \d+"/.exec(svg)!;
  const dim = Number(vb[1]);
  const scale = 4;
  const px = dim * scale;
  const data = new Uint8ClampedArray(px * px * 4).fill(255);
  const re = /M(\d+) (\d+)h1v1h-1z/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(svg))) {
    for (let y = 0; y < scale; y++)
      for (let x = 0; x < scale; x++) {
        const o = ((Number(m[2]) * scale + y) * px + Number(m[1]) * scale + x) * 4;
        data[o] = data[o + 1] = data[o + 2] = 0;
      }
  }
  return jsQR(data, px, px)?.data;
}

describe('buildLabelSheetHtml', () => {
  it('24 labels fit one page, 25 need two', () => {
    expect((buildLabelSheetHtml(items(24)).match(/class="page"/g) ?? []).length).toBe(1);
    expect((buildLabelSheetHtml(items(25)).match(/class="page"/g) ?? []).length).toBe(2);
    // no inline page breaks beyond the page wrappers
    expect(buildLabelSheetHtml(items(24)).split('<body>')[1]).not.toContain('page-break');
  });
  it('declares A4 with 8 mm margins and 63.5 x 33.9 mm labels', () => {
    const h = buildLabelSheetHtml(items(1));
    expect(h).toContain('@page { size: A4; margin: 8mm }');
    expect(h).toContain('63.5mm');
    expect(h).toContain('33.9mm');
  });
  it('encodes the right copy id in each QR (decoded with jsQR)', () => {
    const html = buildLabelSheetHtml([item(1), item(4207), item(22920)]);
    for (const n of [1, 4207, 22920]) expect(decodeAfter(html, `data-acc="${n}"`)).toBe(`LIB1:ACC-${n}`);
  });
  it('shows accession, title and call number', () => {
    const h = buildLabelSheetHtml([item(77, 'Signals')]);
    expect(h).toContain('Acc. 77');
    expect(h).toContain('Signals');
    expect(h).toContain('QA 77');
  });
  it('escapes html in titles and call numbers', () => {
    const h = buildLabelSheetHtml([{ ...item(1, '<script>alert(1)</script> & Co'), callNo: '"x"<b>' }]);
    expect(h).not.toContain('<script>');
    expect(h).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; Co');
    expect(h).toContain('&quot;x&quot;&lt;b&gt;');
  });
});

function fakeRepo(total: number) {
  const calls: BookPageQuery[] = [];
  const all: Book[] = Array.from({ length: total }, (_, i) => ({ id: `LIB1:ACC-${i + 1}`, accNo: i + 1, title: `T${i + 1}`, callNo: `C${i + 1}` }) as Book);
  return {
    calls,
    repo: {
      async getBooksPage(q: BookPageQuery): Promise<Page<Book>> {
        calls.push(q);
        const lim = Math.min(q.limit ?? 50, 50);
        const rows = all.filter((b) => b.accNo! > (q.after ?? 0) && b.accNo! >= (q.accFrom ?? 0) && b.accNo! <= (q.accTo ?? Infinity));
        const items = rows.slice(0, lim);
        return { items, next: rows.length > lim ? items[items.length - 1].accNo! : null };
      }
    }
  };
}

describe('selectLabelItems', () => {
  it('pages a 130 copy range in 3 calls', async () => {
    const { repo, calls } = fakeRepo(3000);
    const r = await selectLabelItems(repo, { accFrom: 1, accTo: 130 });
    expect(r.items).toHaveLength(130);
    expect(r.truncated).toBe(false);
    expect(calls).toHaveLength(3);
    expect(r.items[0]).toEqual({ copyId: 'LIB1:ACC-1', accNo: 1, title: 'T1', callNo: 'C1' });
  });
  it('stops at the cap of 480 and flags truncated', async () => {
    const { repo } = fakeRepo(3000);
    const r = await selectLabelItems(repo, { accFrom: 1, accTo: 2000 });
    expect(r.items).toHaveLength(480);
    expect(r.truncated).toBe(true);
  });
  it('a reversed range returns nothing without reading', async () => {
    const { repo, calls } = fakeRepo(10);
    expect(await selectLabelItems(repo, { accFrom: 9, accTo: 2 })).toEqual({ items: [], truncated: false });
    expect(calls).toHaveLength(0);
  });
  it('department selection passes the department filter', async () => {
    const { repo, calls } = fakeRepo(10);
    await selectLabelItems(repo, { department: 'Mechanical Engineering' });
    expect(calls[0].department).toBe('Mechanical Engineering');
  });
});
