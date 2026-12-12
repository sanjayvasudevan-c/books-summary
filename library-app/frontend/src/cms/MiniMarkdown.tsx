import React from 'react';
import { Linking, Text, View } from 'react-native';

export type Span = { t: 'text' | 'b' | 'i' | 'code' | 'link'; text: string; href?: string; kids?: Span[] };
export type Block =
  | { type: 'h'; level: 1 | 2 | 3; spans: Span[] }
  | { type: 'p'; spans: Span[] }
  | { type: 'ul' | 'ol'; items: Span[][] }
  | { type: 'code'; text: string };

const HTTPS = /^https:\/\/[^\s]+$/i;

/** Inline syntax: **bold**, *italic*, `code`, [text](https://link). Anything else stays plain text; no HTML. */
export function parseInline(src: string): Span[] {
  const out: Span[] = [];
  let i = 0;
  let buf = '';
  const flush = () => {
    if (buf) out.push({ t: 'text', text: buf });
    buf = '';
  };
  while (i < src.length) {
    const rest = src.slice(i);
    let m: RegExpExecArray | null;
    if ((m = /^`([^`]+)`/.exec(rest))) {
      flush();
      out.push({ t: 'code', text: m[1] });
    } else if ((m = /^\*\*(.+?)\*\*(?!\*)/.exec(rest)) || (m = /^\*\*(.+)\*\*/.exec(rest))) {
      flush();
      out.push({ t: 'b', text: m[1], kids: parseInline(m[1]) });
    } else if ((m = /^\*([^*\s][^*]*?)\*/.exec(rest))) {
      flush();
      out.push({ t: 'i', text: m[1], kids: parseInline(m[1]) });
    } else if ((m = /^\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))*)\)/.exec(rest))) {
      flush();
      if (HTTPS.test(m[2])) out.push({ t: 'link', text: m[1], href: m[2] });
      else out.push({ t: 'text', text: m[1] }); // javascript:, http:, relative: plain text only
    } else {
      buf += src[i];
      i += 1;
      continue;
    }
    i += m[0].length;
  }
  flush();
  return out;
}

export function parseMiniMarkdown(source: string): Block[] {
  const lines = (source ?? '').replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let para: string[] = [];
  const endPara = () => {
    if (para.length) blocks.push({ type: 'p', spans: parseInline(para.join(' ')) });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^```/.test(line)) {
      endPara();
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) body.push(lines[i++]); // an unterminated fence runs to the end
      blocks.push({ type: 'code', text: body.join('\n') });
      continue;
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      endPara();
      blocks.push({ type: 'h', level: h[1].length as 1 | 2 | 3, spans: parseInline(h[2]) });
      continue;
    }
    const li = /^\s*(?:([-*])|(\d+)\.)\s+(.*)$/.exec(line);
    if (li) {
      endPara();
      const type = li[1] ? 'ul' : 'ol';
      const last = blocks[blocks.length - 1];
      if (last && last.type === type) last.items.push(parseInline(li[3]));
      else blocks.push({ type, items: [parseInline(li[3])] });
      continue;
    }
    if (line.trim() === '') endPara();
    else para.push(line.trim());
  }
  endPara();
  return blocks;
}

const Spans: React.FC<{ spans: Span[] }> = ({ spans }) => (
  <>
    {spans.map((s, i) => {
      if (s.t === 'b') return <Text key={i} className="font-bold"><Spans spans={s.kids ?? []} /></Text>;
      if (s.t === 'i') return <Text key={i} className="italic"><Spans spans={s.kids ?? []} /></Text>;
      if (s.t === 'code') return <Text key={i} className="bg-slate-100 text-slate-800">{s.text}</Text>;
      if (s.t === 'link') return <Text key={i} className="text-sky-700 underline" onPress={() => Linking.openURL(s.href!)}>{s.text}</Text>;
      return <Text key={i}>{s.text}</Text>;
    })}
  </>
);

export const MiniMarkdown: React.FC<{ source: string }> = ({ source }) => (
  <View>
    {parseMiniMarkdown(source).map((b, i) => {
      if (b.type === 'h') {
        const size = b.level === 1 ? 'text-xl' : b.level === 2 ? 'text-lg' : 'text-base';
        return <Text key={i} className={`${size} font-bold text-slate-900 mt-3 mb-1`}><Spans spans={b.spans} /></Text>;
      }
      if (b.type === 'p') return <Text key={i} className="text-sm text-slate-800 mb-2"><Spans spans={b.spans} /></Text>;
      if (b.type === 'code') return <Text key={i} className="text-xs bg-slate-100 text-slate-800 p-2 rounded mb-2">{b.text}</Text>;
      return (
        <View key={i} className="mb-2">
          {b.items.map((it, j) => (
            <Text key={j} className="text-sm text-slate-800">{`${b.type === 'ol' ? `${j + 1}. ` : '- '}`}<Spans spans={it} /></Text>
          ))}
        </View>
      );
    })}
  </View>
);
