import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRoadmaps } from '../../hooks/useRoadmap';

/** The published roadmaps: one plain row each. */
export const RoadmapsList: React.FC<{ onOpen: (id: string) => void }> = ({ onOpen }) => {
  const { roadmaps, loading, error, reload } = useRoadmaps();
  if (loading) return <Text className="p-4 text-slate-500">Loading...</Text>;
  if (error || !roadmaps) {
    return (
      <View className="p-4">
        <Text testID="roadmaps-error" className="text-slate-700 mb-2">Roadmaps are not available right now.</Text>
        <Pressable testID="roadmaps-retry" onPress={reload}><Text className="text-sky-700 font-bold">Try again</Text></Pressable>
      </View>
    );
  }
  if (roadmaps.length === 0) return <Text testID="roadmaps-empty" className="p-4 text-slate-500">No roadmaps are published yet.</Text>;
  return (
    <ScrollView className="flex-1 bg-white" contentContainerStyle={{ padding: 16 }}>
      {roadmaps.map((r) => (
        <Pressable key={r.id} testID={`roadmap-${r.id}`} onPress={() => onOpen(r.id)} className="p-4 rounded-2xl border border-slate-200 mb-3">
          <Text className="text-base font-bold text-slate-900">{r.title}</Text>
          {r.summary ? <Text className="text-xs text-slate-500 mt-1" numberOfLines={3}>{r.summary}</Text> : null}
          <Text className="text-xs text-slate-600 mt-2">
            {[r.level, r.estWeeks ? `${r.estWeeks} weeks` : null, `${r.stages.length} stages`, r.sample ? 'Sample' : null].filter(Boolean).join(' · ')}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
};
