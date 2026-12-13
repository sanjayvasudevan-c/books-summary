import React, { Suspense } from 'react';
import { Text } from 'react-native';
import type { Lane } from './types';

// The reels pager and its cards download only when a student opens Reels.
const LazyReels = React.lazy(() => import('../../reels/ReelsScreen').then((m) => ({ default: m.ReelsScreen })));
const Reels: React.FC = () =>
  React.createElement(
    Suspense,
    { fallback: React.createElement(Text, { className: 'p-4 text-slate-500' }, 'Loading...') },
    React.createElement(LazyReels)
  );

/** Lane V7 owns this file. */
export const LANE: Lane = {
  rows: [
    { key: 'reels', title: 'Reels', subtitle: 'Short swipe cards with soft sound.', testID: 'open-reels' }
  ],
  routes: {
    reels: { title: 'Reels', screen: Reels }
  }
};
