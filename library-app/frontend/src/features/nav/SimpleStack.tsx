import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, Text, View } from 'react-native';

export interface Route {
  name: string;
  params?: Record<string, any>;
}
export interface StackApi {
  push(name: string, params?: Record<string, any>): void;
  pop(): void;
  replace(name: string, params?: Record<string, any>): void;
  params: Record<string, any>;
  canGoBack: boolean;
}

const Ctx = createContext<StackApi | null>(null);

export function useStack(): StackApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStack must be used inside a SimpleStack');
  return v;
}

export interface SimpleStackProps {
  initial: Route;
  screens: Record<string, React.ComponentType<any>>;
  titles?: Record<string, string>;
  /** Called when Back is pressed on the first screen. */
  onExit: () => void;
}

/** A small state-based stack for the admin content screens: a Back bar and the current screen. No router dependency. */
export const SimpleStack: React.FC<SimpleStackProps> = ({ initial, screens, titles = {}, onExit }) => {
  const [stack, setStack] = useState<Route[]>([initial]);
  const top = stack[stack.length - 1];

  const pop = useCallback(() => {
    if (stack.length <= 1) onExit();
    else setStack((s) => s.slice(0, -1));
  }, [stack.length, onExit]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      pop();
      return true;
    });
    return () => sub.remove();
  }, [pop]);

  const api = useMemo<StackApi>(
    () => ({
      push: (name, params) => setStack((s) => [...s, { name, params }]),
      pop,
      replace: (name, params) => setStack((s) => [...s.slice(0, -1), { name, params }]),
      params: top.params ?? {},
      canGoBack: stack.length > 1
    }),
    [pop, top, stack.length]
  );

  const Screen = screens[top.name];
  return (
    <Ctx.Provider value={api}>
      <View className="flex-1">
        <View className="flex-row items-center px-4 py-3 border-b border-slate-200 bg-white">
          <Pressable testID="stack-back" onPress={pop} accessibilityRole="button" className="pr-4 py-1">
            <Text className="text-sm font-bold text-sky-700">Back</Text>
          </Pressable>
          <Text className="text-base font-bold text-slate-900" numberOfLines={1}>{titles[top.name] ?? top.name}</Text>
        </View>
        <View className="flex-1">{Screen ? <Screen key={stack.length} {...(top.params ?? {})} /> : <Text className="p-4 text-slate-500">Unknown screen</Text>}</View>
      </View>
    </Ctx.Provider>
  );
};
