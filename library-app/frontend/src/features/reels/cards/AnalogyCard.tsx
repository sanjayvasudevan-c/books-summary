import React from 'react';
import { View } from 'react-native';
import { Body, CardBodyProps, Headline, Kicker } from './shared';

export const AnalogyCard: React.FC<CardBodyProps> = ({ card }) => (
  <View>
    <Kicker>THINK OF IT LIKE THIS</Kicker>
    <Headline>{card.headline}</Headline>
    {card.body ? <Body>{card.body}</Body> : null}
  </View>
);
