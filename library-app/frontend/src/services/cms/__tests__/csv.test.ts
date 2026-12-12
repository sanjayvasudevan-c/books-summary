import { parseCsv, toCsv } from '../csv';

describe('parseCsv', () => {
  it('strips the BOM, handles CRLF, quoted commas and a blank trailing line', async () => {
    const { rows, errors } = await parseCsv('﻿slug, name ,aliases\r\nlinux,"Linux, the kernel",a|b\r\nos,OS,\r\n\r\n');
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      { slug: 'linux', name: 'Linux, the kernel', aliases: 'a|b' },
      { slug: 'os', name: 'OS', aliases: '' }
    ]);
  });
  it('detects a semicolon delimiter and skips whitespace-only lines', async () => {
    const { rows } = await parseCsv('slug;name\nlinux;Linux\n  ;  \nos;OS');
    expect(rows.map((r) => r.slug)).toEqual(['linux', 'os']);
  });
  it('reports duplicate headers and quotes escaped quotes on the way out', async () => {
    const { errors } = await parseCsv('a,a\n1,2');
    expect(errors).toContain('Duplicate column: a');
    expect(toCsv([{ a: 'say "hi", ok', b: 2 }], ['a', 'b'])).toBe('a,b\r\n"say ""hi"", ok",2\r\n');
  });
  it('empty input gives no rows', async () => {
    expect((await parseCsv('')).rows).toEqual([]);
  });
});
