import React from 'react';
import { Pressable, Text, View } from 'react-native';
import type { CatalogTitle } from '../../services/catalogRepository';
import type { ReelCardData } from '../../services/reels/types';
import { CARD_BODIES } from './cards';

// Literal class names so NativeWind can see every one of them.
const PALETTES: Record<string, string> = {
  sky: 'bg-sky-700', violet: 'bg-violet-700', emerald: 'bg-emerald-700', amber: 'bg-amber-700', rose: 'bg-rose-700', slate: 'bg-slate-800'
};
const CTA_LABEL: Record<string, string> = {
  title: 'Open book', stage: 'Open roadmap', post: 'Open post', issue: 'Open issue', url: 'Open link'
};

export interface ReelCardProps {
  card: ReelCardData;
  title?: CatalogTitle | null;
  height: number;
  index: number;
  total: number;
  saved: boolean;
  learned: boolean;
  onSave: () => void;
  onLearned: () => void;
  onCta: () => void;
}

export const ReelCard: React.FC<ReelCardProps> = ({ card, title, height, index, total, saved, learned, onSave, onLearned, onCta }) => {
  const Body = CARD_BODIES[card.type];
  const bg = PALETTES[card.palette ?? ''] ?? PALETTES.slate;
  return (
    <View testID={`reel-${card.id}`} style={{ height }} className={`${bg} px-6 pt-4 pb-6`}>
      <View className="flex-row mb-4">
        {Array.from({ length: total }, (_, i) => (
          <View key={i} className={`flex-1 h-1 rounded-full mr-1 ${i === index ? 'bg-white' : 'bg-white/30'}`} />
        ))}
      </View>
      <View className="flex-row items-center">
        {title ? (
          <View className="rounded-full bg-white/20 px-3 py-1 mr-2 max-w-[75%]">
            <Text className="text-xs text-white" numberOfLines={1}>{title.title}</Text>
          </View>
        ) : null}
        {card.sample ? <Text className="text-xs text-white/60">sample</Text> : null}
      </View>
      <View className="flex-1 justify-center">
        <Body card={card} title={title} />
      </View>
      <View className="flex-row">
        <Pressable testID="reel-save" accessibilityRole="button" onPress={onSave} className={`rounded-full px-4 py-3 mr-2 ${saved ? 'bg-white' : 'bg-white/20'}`}>
          <Text className={`text-sm font-bold ${saved ? 'text-slate-900' : 'text-white'}`}>{saved ? 'Saved' : 'Save'}</Text>
        </Pressable>
        <Pressable testID="reel-learned" accessibilityRole="button" onPress={onLearned} className={`rounded-full px-4 py-3 mr-2 ${learned ? 'bg-white' : 'bg-white/20'}`}>
          <Text className={`text-sm font-bold ${learned ? 'text-slate-900' : 'text-white'}`}>{learned ? 'Learned, counted' : 'Learned'}</Text>
        </Pressable>
        {card.ctaKind && card.ctaId ? (
          <Pressable testID="reel-cta" accessibilityRole="button" onPress={onCta} className="rounded-full bg-white px-4 py-3">
            <Text className="text-sm font-bold text-slate-900">{CTA_LABEL[card.ctaKind]}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};
