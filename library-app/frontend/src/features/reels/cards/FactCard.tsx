import React from 'react';
import { Text, View } from 'react-native';
import { Body, CardBodyProps, Headline, Kicker } from './shared';

export const FactCard: React.FC<CardBodyProps> = ({ card }) => (
  <View>
    <Kicker>DID YOU KNOW</Kicker>
    <Headline>{card.headline}</Headline>
    {card.body ? <Body>{card.body}</Body> : null}
    {card.sourceNote ? <Text className="text-xs text-white/60 mt-4">{`Source: ${card.sourceNote}`}</Text> : null}
  </View>
);
