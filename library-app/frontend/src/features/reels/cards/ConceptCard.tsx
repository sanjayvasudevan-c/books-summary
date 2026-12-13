import React from 'react';
import { Text, View } from 'react-native';
import { Body, CardBodyProps, Headline, Kicker } from './shared';

export const ConceptCard: React.FC<CardBodyProps> = ({ card }) => (
  <View>
    <Kicker>CONCEPT</Kicker>
    <Headline>{card.headline}</Headline>
    {card.body ? <Body>{card.body}</Body> : null}
    <View className="mt-4">
      {(card.bullets ?? []).map((b, i) => (
        <View key={i} className="flex-row mt-2">
          <Text className="text-base font-bold text-white/70 mr-2">{`${i + 1}.`}</Text>
          <Text className="flex-1 text-base text-white">{b}</Text>
        </View>
      ))}
    </View>
  </View>
);
