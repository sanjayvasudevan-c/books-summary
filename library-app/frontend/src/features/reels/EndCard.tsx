import React from 'react';
import { Pressable, Text, View } from 'react-native';

export interface EndCardProps {
  height: number;
  /** Up to three topic slugs of the session. */
  topics: string[];
  topicNames?: Record<string, string>;
  onFindBooks: () => void;
}

export const EndCard: React.FC<EndCardProps> = ({ height, topics, topicNames = {}, onFindBooks }) => (
  <View testID="reel-end" style={{ height }} className="bg-slate-900 px-6 py-8 justify-center">
    <Text className="text-xs font-bold tracking-widest text-white/60 mb-3">SESSION COMPLETE</Text>
    <Text className="text-3xl font-black text-white">Done for now</Text>
    {topics.length > 0 ? <Text className="text-base text-white/80 mt-4">Today you saw</Text> : null}
    <View className="flex-row flex-wrap mt-2">
      {topics.map((t) => (
        <View key={t} className="rounded-full bg-white/15 px-3 py-1 mr-2 mb-2">
          <Text className="text-sm text-white">{topicNames[t] ?? t.replace(/-/g, ' ')}</Text>
        </View>
      ))}
    </View>
    <Pressable testID="reel-find-books" accessibilityRole="button" onPress={onFindBooks} className="rounded-full bg-white px-5 py-3 mt-6 self-start">
      <Text className="text-sm font-bold text-slate-900">Find these books</Text>
    </Pressable>
  </View>
);
