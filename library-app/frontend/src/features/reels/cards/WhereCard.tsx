import React from 'react';
import { Text, View } from 'react-native';
import type { CatalogTitle } from '../../../services/catalogRepository';
import { Body, CardBodyProps, Headline, Kicker, Pane } from './shared';

/** The location line comes only from the catalog pack row of the book (home section and call number), never from text stored on the card. */
export function locationLine(t: CatalogTitle | null | undefined): string {
  if (!t) return 'The shelf location appears once the catalog has loaded.';
  return [`Section ${t.section}`, t.callNo && `Call no ${t.callNo}`].filter(Boolean).join(' · ');
}

export const WhereCard: React.FC<CardBodyProps> = ({ card, title }) => (
  <View>
    <Kicker>WHERE TO FIND IT</Kicker>
    <Headline>{card.headline}</Headline>
    {card.body ? <Body>{card.body}</Body> : null}
    <Pane label={title ? title.title.toUpperCase() : 'ON THE SHELF'}>
      <Text testID="where-location">{locationLine(title)}</Text>
    </Pane>
  </View>
);
