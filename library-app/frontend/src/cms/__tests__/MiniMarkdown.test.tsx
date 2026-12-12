import React from 'react';
import { render } from '@testing-library/react-native';
import { MiniMarkdown, parseInline, parseMiniMarkdown } from '../MiniMarkdown';

describe('parseMiniMarkdown', () => {
  it('empty and whitespace give no blocks', () => {
    expect(parseMiniMarkdown('')).toEqual([]);
    expect(parseMiniMarkdown('  \n\n ')).toEqual([]);
  });
  it('headings, paragraphs joined by soft breaks, lists and fences', () => {
    const b = parseMiniMarkdown('# One\n## Two\n### Three\nline a\nline b\n\n- x\n- y\n1. p\n2. q\n```\ncode here\n```');
    expect(b.map((x) => x.type)).toEqual(['h', 'h', 'h', 'p', 'ul', 'ol', 'code']);
    expect((b[0] as any).level).toBe(1);
    expect((b[3] as any).spans[0].text).toBe('line a line b');
    expect((b[4] as any).items).toHaveLength(2);
    expect((b[6] as any).text).toBe('code here');
  });
  it('an unterminated fence runs to the end instead of throwing', () => {
    const b = parseMiniMarkdown('before\n```\nstill code\nmore');
    expect(b[1]).toEqual({ type: 'code', text: 'still code\nmore' });
  });
  it('#### is not a heading and a hash without space is text', () => {
    expect(parseMiniMarkdown('#### no')[0].type).toBe('p');
    expect(parseMiniMarkdown('#tag')[0].type).toBe('p');
  });
});

describe('parseInline', () => {
  it('bold, italic, code, nested emphasis', () => {
    const s = parseInline('a **b *c* d** `e` *f*');
    expect(s.map((x) => x.t)).toEqual(['text', 'b', 'text', 'code', 'text', 'i']);
    expect(s[1].kids!.map((x) => x.t)).toEqual(['text', 'i', 'text']);
  });
  it('https links become links; javascript:, http: and relative links render as plain text', () => {
    expect(parseInline('[ok](https://example.com/a)')[0]).toMatchObject({ t: 'link', href: 'https://example.com/a' });
    for (const bad of ['javascript:alert(1)', 'http://example.com', '/relative', 'data:text/html,x']) {
      const spans = parseInline(`[click](${bad})`);
      expect(spans).toEqual([{ t: 'text', text: 'click' }]);
    }
  });
  it('unclosed markers stay literal', () => {
    expect(parseInline('2 * 3 and **open')).toEqual([{ t: 'text', text: '2 * 3 and **open' }]);
  });
  it('HTML is not interpreted', () => {
    expect(parseInline('<b>x</b>')).toEqual([{ t: 'text', text: '<b>x</b>' }]);
  });
});

describe('MiniMarkdown component', () => {
  it('renders text and never an anchor for unsafe links', async () => {
    const ui = await render(<MiniMarkdown source={'# Title\nHello [bad](javascript:alert(1)) and [good](https://example.com)'} />);
    expect(ui.getByText('Title')).toBeTruthy();
    expect(ui.getByText('bad')).toBeTruthy();
    expect(ui.getByText('good').props.onPress).toBeDefined();
    expect(ui.getByText('bad').props.onPress).toBeUndefined();
  });
});
