import React from 'react';
import type { Lane } from './types';

const AssistantScreen = React.lazy(() => import('../../assistant/AssistantScreen').then((m) => ({ default: m.AssistantScreen })));

/** Lane V9 owns this file. The assistant screen is lazy: students download it only when they open the row. */
const Screen: React.ComponentType<any> = (props) =>
  React.createElement(
    React.Suspense,
    { fallback: null },
    React.createElement(AssistantScreen, props)
  );

export const LANE: Lane = {
  rows: [
    { key: 'assistant', title: 'Ask the librarian', subtitle: 'Questions answered from the library.', testID: 'open-assistant' }
  ],
  routes: {
    assistant: { title: 'Ask the librarian', screen: Screen }
  }
};
