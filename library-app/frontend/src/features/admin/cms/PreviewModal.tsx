import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { ContentType } from '../../../cms/types';
import { MiniMarkdown } from '../../../cms/MiniMarkdown';

type V = Record<string, any>;
const Title: React.FC<{ children: React.ReactNode }> = ({ children }) => <Text className="text-xl font-bold text-slate-900 mb-1">{children}</Text>;
const Muted: React.FC<{ children: React.ReactNode }> = ({ children }) => <Text className="text-xs text-slate-500 mb-2">{children}</Text>;
const Body: React.FC<{ children: React.ReactNode }> = ({ children }) => <Text className="text-sm text-slate-800 mb-2">{children}</Text>;
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);

const Post: React.FC<{ value: V; kind: string }> = ({ value, kind }) => (
  <View>
    <Muted>{`${kind} in ${value.clubId ?? 'a club'}`}</Muted>
    <Title>{value.title}</Title>
    {value.excerpt ? <Body>{value.excerpt}</Body> : null}
    {value.eventAt ? <Muted>{`${value.eventAt}${value.venue ? ` at ${value.venue}` : ''}`}</Muted> : null}
    {value.audioUrl ? <Muted>{`Listen: ${value.audioUrl}`}</Muted> : null}
    <MiniMarkdown source={String(value.body ?? value.showNotes ?? '')} />
  </View>
);

/** The registry later phases swap real student components into: PREVIEWS[type] = Component. */
export const PREVIEWS: Record<ContentType, React.ComponentType<{ value: V }>> = {
  article: ({ value }) => <Post value={value} kind="Article" />,
  podcast: ({ value }) => <Post value={value} kind="Podcast" />,
  event: ({ value }) => <Post value={value} kind="Event" />,
  club: ({ value }) => (
    <View>
      <Title>{value.name}</Title>
      {value.tagline ? <Muted>{value.tagline}</Muted> : null}
      <Body>{value.description}</Body>
    </View>
  ),
  topic: ({ value }) => (
    <View>
      <Title>{value.name}</Title>
      <Muted>{list(value.aliases).join(', ')}</Muted>
    </View>
  ),
  titleContent: ({ value }) => (
    <View>
      <Title>{value.hook ?? `Summary of ${value.titleId}`}</Title>
      <Body>{value.summary}</Body>
      {list(value.chapters).map((c, i) => (
        <Text key={i} className="text-sm text-slate-700">{`${i + 1}. ${typeof c === 'string' ? c : c?.title ?? ''}`}</Text>
      ))}
    </View>
  ),
  reel: ({ value }) => (
    <View className="rounded-2xl bg-slate-900 p-5">
      <Text className="text-xs text-sky-300 mb-2">{String(value.type ?? '').toUpperCase()}</Text>
      <Text className="text-xl font-bold text-white mb-2">{value.statValue ?? value.headline}</Text>
      {value.statCaption || value.body ? <Text className="text-sm text-slate-200 mb-2">{value.statCaption ?? value.body}</Text> : null}
      {value.front ? <Text className="text-sm text-slate-200 mb-1">{`Q: ${value.front}`}</Text> : null}
      {value.back ? <Text className="text-sm text-slate-200 mb-1">{`A: ${value.back}`}</Text> : null}
      {value.myth ? <Text className="text-sm text-slate-200 mb-1">{`Myth: ${value.myth}`}</Text> : null}
      {value.fact ? <Text className="text-sm text-slate-200 mb-1">{`Fact: ${value.fact}`}</Text> : null}
      {list(value.bullets).map((b, i) => (
        <Text key={i} className="text-sm text-slate-200">{`- ${b}`}</Text>
      ))}
    </View>
  ),
  roadmap: ({ value }) => (
    <View>
      <Title>{value.title}</Title>
      <Body>{value.summary}</Body>
      {list(value.stages).map((s, i) => (
        <Text key={i} className="text-sm text-slate-800">{`${i + 1}. ${s.title ?? ''}`}</Text>
      ))}
    </View>
  ),
  weeklyIssue: ({ value }) => (
    <View>
      <Title>{value.title ?? value.week}</Title>
      {list(value.items).map((it, i) => (
        <View key={i} className="mb-2">
          <Text className="text-sm font-bold text-slate-900">{it.title}</Text>
          <Text className="text-xs text-slate-600">{`${it.source ?? ''}${it.note ? ` - ${it.note}` : ''}`}</Text>
        </View>
      ))}
    </View>
  ),
  settings: ({ value }) => <Body>{JSON.stringify(value)}</Body>,
  loanRules: ({ value }) => <Body>{JSON.stringify(value)}</Body>
};

export interface PreviewModalProps {
  visible: boolean;
  type: ContentType;
  value: V;
  onClose: () => void;
}

export const PreviewModal: React.FC<PreviewModalProps> = ({ visible, type, value, onClose }) => {
  const Preview = PREVIEWS[type];
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 bg-white">
        <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-200">
          <Text className="text-base font-bold text-slate-900">Preview as student</Text>
          <Pressable testID="preview-close" onPress={onClose} className="px-3 py-1">
            <Text className="text-sm font-bold text-sky-700">Close</Text>
          </Pressable>
        </View>
        <ScrollView className="flex-1 p-4">
          <Preview value={value} />
        </ScrollView>
      </View>
    </Modal>
  );
};

// --- V7 begin --- (append-only: lane V7 swaps the reel preview for the real student card)
import { ReelPreview } from '../../reels/ReelPreview';
PREVIEWS.reel = ReelPreview;
// --- V7 end ---
