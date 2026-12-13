import React, { useCallback, useRef, useState } from 'react';
import { FlatList, Linking, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useReelsSession } from '../../hooks/useReelsSession';
import type { ReelCardData } from '../../services/reels/types';
import { useStack } from '../nav/SimpleStack';
import { EndCard } from './EndCard';
import { ReelCard } from './ReelCard';

type Viewable = { index?: number | null; isViewable: boolean };
type Item = { kind: 'card'; card: ReelCardData; index: number } | { kind: 'end' };

const Notice: React.FC<{ testID: string; title: string; text: string; onRetry?: () => void }> = ({ testID, title, text, onRetry }) => (
  <View testID={testID} className="flex-1 bg-white p-6 justify-center">
    <Text className="text-2xl font-black text-slate-900">{title}</Text>
    <Text className="text-base text-slate-600 mt-2">{text}</Text>
    {onRetry ? (
      <Pressable testID="reels-retry" onPress={onRetry} className="self-start mt-4 px-4 py-2 rounded-full border border-slate-300">
        <Text className="text-sm font-bold text-slate-800">Try again</Text>
      </Pressable>
    ) : null}
  </View>
);

export interface ReelsViewProps {
  /** Opens another screen of the Explore stack. */
  open: (route: string, params?: Record<string, unknown>) => void;
}

/** The reels pager. Separate from ReelsScreen so it can run without a stack. */
export const ReelsView: React.FC<ReelsViewProps> = ({ open }) => {
  const r = useReelsSession();
  const win = useWindowDimensions();
  const [measured, setMeasured] = useState(0);
  const height = measured > 0 ? measured : win.height;
  // FlatList wants a stable viewability callback: it reads the latest setCurrent through a ref.
  const setIdx = useRef(r.setCurrent);
  setIdx.current = r.setCurrent;
  const onViewable = useRef(({ viewableItems }: { viewableItems: Viewable[] }) => {
    const first = viewableItems.find((v) => v.isViewable && typeof v.index === 'number');
    if (first && typeof first.index === 'number') setIdx.current(first.index);
  });
  const viewability = useRef({ itemVisiblePercentThreshold: 60 });

  const onCta = useCallback(
    (c: ReelCardData) => {
      if (!c.ctaKind || !c.ctaId) return;
      if (c.ctaKind === 'title') {
        r.countOpenBook(c.id);
        open('title', { id: c.ctaId });
      } else if (c.ctaKind === 'stage') open('roadmaps', { stage: c.ctaId });
      else if (c.ctaKind === 'post') open('clubs', { postId: c.ctaId });
      else if (c.ctaKind === 'issue') open('techweekly', { issue: c.ctaId });
      else if (/^https:\/\//i.test(c.ctaId)) Linking.openURL(c.ctaId).catch(() => undefined);
    },
    [open, r]
  );

  const s = r.state;
  if (s.status === 'loading') return <Text testID="reels-loading" className="p-4 text-slate-500">Loading...</Text>;
  if (s.status === 'error') return <Notice testID="reels-error" title="Reels are not available" text="Check your connection and try again." onRetry={r.reload} />;
  if (s.status === 'empty') return <Notice testID="reels-empty" title="No reels yet" text="The library team has not published any reels yet." />;
  if (s.status === 'blocked') {
    return s.reason === 'quiet' ? (
      <Notice testID="reels-quiet" title="Back tomorrow" text="Reels rest during quiet hours. Come back in the morning." />
    ) : (
      <Notice testID="reels-limit" title="Back tomorrow" text="You have finished today's reel sessions. Take a break and come back tomorrow." />
    );
  }

  const items: Item[] = [...r.session.map((card, index) => ({ kind: 'card' as const, card, index })), { kind: 'end' as const }];
  const saved = new Set(r.activity?.reelsSaved ?? []);
  const learned = new Set(r.activity?.learnedIds ?? []);

  return (
    <View className="flex-1 bg-black" onLayout={(e) => setMeasured(Math.round(e.nativeEvent.layout.height))}>
      <FlatList
        testID="reels-list"
        data={items}
        keyExtractor={(it) => (it.kind === 'end' ? 'end' : it.card.id)}
        renderItem={({ item }) =>
          item.kind === 'end' ? (
            <EndCard height={height} topics={r.endTopics} onFindBooks={() => open('search')} />
          ) : (
            <ReelCard
              card={item.card}
              title={r.titleOf(item.card)}
              height={height}
              index={item.index}
              total={r.session.length}
              saved={saved.has(item.card.id)}
              learned={learned.has(item.card.id)}
              onSave={() => r.toggleSave(item.card.id)}
              onLearned={() => r.markLearned(item.card.id)}
              onCta={() => onCta(item.card)}
            />
          )
        }
        pagingEnabled
        snapToInterval={height}
        snapToAlignment="start"
        decelerationRate="fast"
        disableIntervalMomentum
        showsVerticalScrollIndicator={false}
        windowSize={3}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        removeClippedSubviews
        initialScrollIndex={r.startIndex < items.length ? r.startIndex : 0}
        getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
        onViewableItemsChanged={onViewable.current}
        viewabilityConfig={viewability.current}
      />
      {!r.soundHidden ? (
        <Pressable
          testID="reels-sound"
          accessibilityRole="button"
          accessibilityLabel={r.soundOn ? 'Turn ambient sound off' : 'Turn ambient sound on'}
          onPress={r.toggleSound}
          className="absolute top-3 right-3 rounded-full bg-black/40 px-3 py-1"
        >
          <Text className="text-xs font-bold text-white">
            {r.soundOn ? (r.soundStatus === 'unavailable' ? 'Sound unavailable' : 'Sound on') : 'Sound off'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
};

export const ReelsScreen: React.FC = () => {
  const stack = useStack();
  const open = useCallback((route: string, params?: Record<string, unknown>) => stack.push(route, params), [stack]);
  return <ReelsView open={open} />;
};
