import React, { Suspense } from 'react';
import { Text } from 'react-native';
import type { Lane } from './types';

/** Lane V8 owns this file. Screens are lazy: students download them only when they open the row. */
const LazyRoadmaps = React.lazy(() => import('../../roadmaps/RoadmapsHost').then((m) => ({ default: m.RoadmapsHost })));
const LazyRequests = React.lazy(() => import('../../requests/MyRequestsScreen').then((m) => ({ default: m.MyRequestsScreen })));

const wrap = (Screen: React.LazyExoticComponent<React.ComponentType<any>>): React.ComponentType<any> => (props) =>
  React.createElement(Suspense, { fallback: React.createElement(Text, { className: 'p-4 text-slate-500' }, 'Loading...') }, React.createElement(Screen, props));

export const LANE: Lane = {
  rows: [
    { key: 'roadmaps', title: 'Roadmaps', subtitle: 'Learning paths with book suggestions.', testID: 'open-roadmaps' },
    { key: 'requests', title: 'My requests', subtitle: 'Ask for a book the library lacks.', testID: 'open-requests' }
  ],
  routes: {
    roadmaps: { title: 'Roadmaps', screen: wrap(LazyRoadmaps) },
    requests: { title: 'My requests', screen: wrap(LazyRequests) }
  }
};
