import React from 'react';
import { View } from 'react-native';
import { Body, CardBodyProps, Headline, Kicker } from './shared';

export const ClubCard: React.FC<CardBodyProps> = ({ card }) => (
  <View>
    <Kicker>CLUB SPOTLIGHT</Kicker>
    <Headline>{card.headline}</Headline>
    {card.body ? <Body>{card.body}</Body> : null}
  </View>
);
