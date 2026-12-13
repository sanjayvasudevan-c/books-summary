import React from 'react';
import { View } from 'react-native';
import { CardBodyProps, Headline, Kicker, Pane } from './shared';

export const MythCard: React.FC<CardBodyProps> = ({ card }) => (
  <View>
    <Kicker>MYTH VS FACT</Kicker>
    <Headline>{card.headline}</Headline>
    {card.myth ? <Pane label="MYTH">{card.myth}</Pane> : null}
    {card.fact ? <Pane label="FACT">{card.fact}</Pane> : null}
  </View>
);
