import React from 'react';
import { Text, View } from 'react-native';
import { CardBodyProps, Headline, Kicker } from './shared';

export const StatCard: React.FC<CardBodyProps> = ({ card }) => (
  <View>
    <Kicker>{card.headline.toUpperCase()}</Kicker>
    <Headline big>{card.statValue ?? ''}</Headline>
    {card.statUnit ? <Text className="text-2xl font-bold text-white/80 mt-1">{card.statUnit}</Text> : null}
    {card.statCaption ? <Text className="text-lg text-white/90 mt-4">{card.statCaption}</Text> : null}
    {card.body ? <Text className="text-base text-white/80 mt-3">{card.body}</Text> : null}
  </View>
);
