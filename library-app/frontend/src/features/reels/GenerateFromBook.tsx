import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useCatalog } from '../../hooks/useCatalog';
import { cmsRepository } from '../../services/cms/cmsRepository';
import { getTitleContent } from '../../services/contentRepository';
import { availableSources, BookContent, DraftSource, ReelDraft, reelFromBook } from '../../services/reels/generate';

export interface GenerateFromBookProps {
  /** Receives the prefilled draft; the editor shows it for the admin to edit. */
  onDraft: (draft: ReelDraft) => void;
}

/** Plain helper for the reel editor: pick a book, pick what to turn into a card. Mount it above the reel form. */
export const GenerateFromBook: React.FC<GenerateFromBookProps> = ({ onDraft }) => {
  const { catalog } = useCatalog();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<{ id: string; title: string; topics: string[] } | null>(null);
  const [content, setContent] = useState<BookContent | null>(null);
  const [note, setNote] = useState('');
  const hits = q.trim().length >= 2 && !picked ? catalog?.search(q, { limit: 5 }) ?? [] : [];

  const pick = async (t: { id: string; title: string; topics: string[] }) => {
    setPicked(t);
    setNote('Loading the book content...');
    let c: BookContent | null = null;
    try {
      c = ((await cmsRepository.getDoc('titleContent', t.id)) as BookContent | null) ?? null; // draft or published, as the admin sees it
    } catch {
      c = null;
    }
    if (!c) {
      const pub = await getTitleContent(t.id).catch(() => null);
      c = pub && pub.coverage !== 'catalog' ? { hook: pub.hook, summary: pub.summary } : null;
    }
    setContent(c);
    setNote(c && availableSources(c).length > 0 ? '' : 'This book has no hook, hotspot or fact yet. Import or write its content first.');
  };

  const make = (source: DraftSource) => {
    if (!picked || !content) return;
    const d = reelFromBook(picked.id, content, { source, topics: picked.topics });
    if (d) onDraft(d);
  };

  const sources = content ? availableSources(content) : [];
  return (
    <View testID="reel-generate" className="p-3 mb-3 rounded-xl bg-slate-50 border border-slate-200">
      <Text className="text-sm font-bold text-slate-900">Generate from book</Text>
      <TextInput
        testID="reel-generate-search"
        value={picked ? picked.title : q}
        onChangeText={(v) => { setPicked(null); setContent(null); setNote(''); setQ(v); }}
        placeholder="Search a title"
        className="border border-slate-300 rounded-lg px-3 py-2 mt-2 text-sm text-slate-900"
      />
      {hits.map((t) => (
        <Pressable key={t.id} testID={`reel-generate-hit-${t.id}`} onPress={() => pick(t)} className="py-2">
          <Text className="text-sm text-sky-700">{`${t.title} (${t.id})`}</Text>
        </Pressable>
      ))}
      {note ? <Text className="text-xs text-slate-500 mt-2">{note}</Text> : null}
      <View className="flex-row flex-wrap mt-2">
        {sources.map((s) => (
          <Pressable key={s} testID={`reel-generate-${s}`} onPress={() => make(s)} className="px-3 py-1 mr-2 mb-1 rounded-full border border-sky-600">
            <Text className="text-xs font-semibold text-sky-700">{s === 'hook' ? 'From hook' : s === 'hotspot' ? 'From concept' : 'From fact'}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
};
