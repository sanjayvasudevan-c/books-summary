import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useStack } from '../nav/SimpleStack';

export const ExploreHome: React.FC = () => {
  const stack = useStack();
  return (
    <View className="flex-1 bg-white p-4">
      <Pressable testID="open-search" onPress={() => stack.push('search')} className="p-4 rounded-2xl border border-slate-200 mb-3">
        <Text className="text-base font-bold text-slate-900">Search</Text>
        <Text className="text-xs text-slate-500 mt-1">Books by title, author, topic or call number.</Text>
      </Pressable>
      <Pressable testID="open-dashboard" onPress={() => stack.push('dashboard')} className="p-4 rounded-2xl border border-slate-200 mb-3">
        <Text className="text-base font-bold text-slate-900">My dashboard</Text>
        <Text className="text-xs text-slate-500 mt-1">Level, streak, badges and top readers.</Text>
      </Pressable>
      <Text className="text-xs text-slate-400 mt-2">Reels, roadmaps, clubs and Tech Weekly will appear here.</Text>
    </View>
  );
};
