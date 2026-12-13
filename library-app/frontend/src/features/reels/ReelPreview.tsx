import React from 'react';
import { View } from 'react-native';
import type { ReelCardData, ReelType } from '../../services/reels/types';
import { CARD_BODIES } from './cards';
import { ReelCard } from './ReelCard';

/**
 * The student card, as the admin preview shows it (one card, no actions that write). It does not load the catalog, so the book chip
 * is missing and a where-to-find card shows its "appears once the catalog has loaded" line. A card of an unknown type shows nothing.
 */
export const ReelPreview: React.FC<{ value: Record<string, any> }> = ({ value }) => {
  if (!(value.type in CARD_BODIES)) return <View />;
  const card = { id: 'preview', topics: [], headline: '', ...value, type: value.type as ReelType } as ReelCardData;
  const noop = () => undefined;
  return (
    <View testID="reel-preview">
      <ReelCard
        card={card}
        title={null}
        height={520}
        index={0}
        total={1}
        saved={false}
        learned={false}
        onSave={noop}
        onLearned={noop}
        onCta={noop}
      />
    </View>
  );
};
