import React from 'react';
import { Text, View } from 'react-native';
import type { CatalogTitle } from '../../../services/catalogRepository';
import type { ReelCardData } from '../../../services/reels/types';

/** What every card body receives: the card itself and, when the card names a book, its catalog row (null until the catalog loads). */
export interface CardBodyProps {
  card: ReelCardData;
  title?: CatalogTitle | null;
}

export const Kicker: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Text className="text-xs font-bold tracking-widest text-white/70 mb-3">{children}</Text>
);
export const Headline: React.FC<{ children: React.ReactNode; big?: boolean }> = ({ children, big }) => (
  <Text className={`${big ? 'text-5xl' : 'text-3xl'} font-black text-white`}>{children}</Text>
);
export const Body: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Text className="text-lg text-white/90 mt-4">{children}</Text>
);
export const Pane: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <View className="rounded-2xl bg-white/15 p-4 mt-4">
    <Text className="text-xs font-bold text-white/70 mb-1">{label}</Text>
    <Text className="text-base text-white">{children}</Text>
  </View>
);
