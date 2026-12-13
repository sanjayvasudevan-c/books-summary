import React from 'react';
import { View } from 'react-native';
import { Body, CardBodyProps, Headline, Kicker } from './shared';

export const HookCard: React.FC<CardBodyProps> = ({ card }) => (
  <View>
    <Kicker>HOOK</Kicker>
    <Headline>{card.headline}</Headline>
    {card.body ? <Body>{card.body}</Body> : null}
  </View>
);
