import React from 'react';
import { View } from 'react-native';
import { Body, CardBodyProps, Headline, Kicker } from './shared';

export const RoadmapCard: React.FC<CardBodyProps> = ({ card }) => (
  <View>
    <Kicker>ROADMAP STEP</Kicker>
    <Headline>{card.headline}</Headline>
    {card.body ? <Body>{card.body}</Body> : null}
  </View>
);
