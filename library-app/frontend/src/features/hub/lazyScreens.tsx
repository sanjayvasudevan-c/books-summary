import React, { Suspense } from 'react';
import { Text } from 'react-native';

/** Wraps a dynamic import in React.lazy plus a Suspense fallback. Tests mock this module (jest cannot run import()). */
export const lazyScreen = (load: () => Promise<{ default: React.ComponentType<any> }>): React.ComponentType<any> => {
  const L = React.lazy(load);
  return (props: any) => (
    <Suspense fallback={<Text className="p-4 text-slate-500">Loading...</Text>}>
      <L {...props} />
    </Suspense>
  );
};
