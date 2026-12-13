import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useRoadmap } from '../../hooks/useRoadmap';
import { COVERAGE_TEXT, countDone, StageRow, stageTitleIds, StageStatus } from '../../services/roadmapRepository';
import { AddStageSheet } from './AddStageSheet';
import { RequestForm } from '../requests/RequestForm';

const NEXT: Record<StageStatus, StageStatus> = { todo: 'doing', doing: 'done', done: 'todo' };
const LABEL: Record<StageStatus, string> = { todo: 'To do', doing: 'Doing', done: 'Done' };

export interface RoadmapScreenProps {
  id: string;
  onBack?: () => void;
  onOpenTitle?: (titleId: string) => void;
}

/** Stages with books (live availability), coverage notes, free resources for gaps, progress and private stages. */
export const RoadmapScreen: React.FC<RoadmapScreenProps> = ({ id, onBack, onOpenTitle }) => {
  const rm = useRoadmap(id);
  const [adding, setAdding] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  if (rm.loading) return <Text className="p-4 text-slate-500">Loading...</Text>;
  if (rm.error || !rm.roadmap) {
    return (
      <View className="p-4">
        <Text testID="roadmap-missing" className="text-slate-700 mb-2">{rm.error ? 'Roadmaps are not available right now.' : 'This roadmap is not published.'}</Text>
        {onBack ? <Pressable testID="roadmap-back" onPress={onBack}><Text className="text-sky-700 font-bold">Back to roadmaps</Text></Pressable> : null}
      </View>
    );
  }
  const { roadmap, rows, status } = rm;
  const { done, total } = countDone(rows, status);

  const toggle = async (stageId: string) => {
    try {
      setNote(null);
      await rm.setStatus(stageId, NEXT[status[stageId] ?? 'todo']);
    } catch (e) {
      setNote((e as Error).message);
    }
  };

  const renderStage = (s: StageRow, i: number) => {
    const st = status[s.id] ?? 'todo';
    const ids = stageTitleIds(s);
    const gap = s.coverage === 'none' || s.coverage === 'dated';
    return (
      <View key={s.id} testID={`stage-${s.id}`} className="p-3 mb-3 rounded-xl border border-slate-200 bg-white">
        <Text className="text-sm font-bold text-slate-900">{`${i + 1}. ${s.title}${s.custom ? ' (mine)' : ''}`}</Text>
        {s.description ? <Text className="text-xs text-slate-600 mt-1">{s.description}</Text> : null}
        <Text testID={`coverage-${s.id}`} className={`text-xs mt-1 ${gap ? 'text-amber-700' : 'text-slate-500'}`}>{COVERAGE_TEXT[s.coverage]}</Text>
        {ids.map((tid) => {
          const t = rm.catalog?.getTitle(tid);
          if (!t) return null;
          const live = rm.avail[tid];
          const n = live ? live.available : t.issuable;
          return (
            <Pressable key={tid} testID={`book-${s.id}-${tid}`} onPress={() => onOpenTitle?.(tid)} className="mt-2">
              <Text className="text-sm text-sky-700">{t.title}</Text>
              <Text className="text-xs text-slate-500">{`${t.authors.join(', ')}${t.year ? ` · ${t.year}` : ''} · ${n > 0 ? `${n} of ${t.copies} on the shelf` : live?.backOn ? `none now, back ${live.backOn}` : 'none on the shelf'}`}</Text>
            </Pressable>
          );
        })}
        {gap || ids.length === 0 ? (
          <View className="mt-2">
            {s.freeResources.length > 0 ? <Text className="text-xs font-bold text-slate-700">Free guides</Text> : null}
            {s.freeResources.map((r) => (
              <Pressable key={r.url} onPress={() => void Linking.openURL(r.url)}><Text className="text-xs text-sky-700 mt-1">{r.label}</Text></Pressable>
            ))}
            {asking === s.id ? (
              <View className="mt-2"><RequestForm initialTitle={s.title} topic={s.topics[0]} roadmapStageRef={`${roadmap.id}/${s.id}`} onCancel={() => setAsking(null)} /></View>
            ) : (
              <Pressable testID={`request-${s.id}`} onPress={() => setAsking(s.id)} className="self-start mt-2 px-3 py-1 rounded-full bg-slate-200"><Text className="text-xs font-bold text-slate-700">Request a book</Text></Pressable>
            )}
          </View>
        ) : null}
        <Pressable testID={`status-${s.id}`} onPress={() => void toggle(s.id)} className={`self-start mt-3 px-3 py-1 rounded-full ${st === 'done' ? 'bg-emerald-600' : st === 'doing' ? 'bg-sky-700' : 'bg-slate-200'}`}>
          <Text className={`text-xs font-bold ${st === 'todo' ? 'text-slate-700' : 'text-white'}`}>{LABEL[st]}</Text>
        </Pressable>
      </View>
    );
  };

  return (
    <ScrollView className="flex-1 bg-white" contentContainerStyle={{ padding: 16, paddingBottom: 80 }}>
      {onBack ? <Pressable testID="roadmap-back" onPress={onBack} className="mb-2"><Text className="text-sm font-bold text-sky-700">Back to roadmaps</Text></Pressable> : null}
      <Text className="text-xl font-black text-slate-900">{roadmap.title}</Text>
      {roadmap.summary ? <Text className="text-xs text-slate-600 mt-1">{roadmap.summary}</Text> : null}
      <Text testID="roadmap-progress" className="text-sm text-slate-800 mt-2 mb-3">{`${done} of ${total} stages done`}</Text>
      {rm.progressError ? <Text className="text-xs text-amber-700 mb-2">Your progress could not be loaded.</Text> : null}
      {note ? <Text testID="roadmap-note" className="text-xs text-red-700 mb-2">{note}</Text> : null}
      {rows.map(renderStage)}
      {adding ? (
        <AddStageSheet stages={rows} customCount={rm.customCount} onAdd={rm.addStage} onClose={() => setAdding(false)} />
      ) : (
        <Pressable testID="add-stage" onPress={() => setAdding(true)} className="self-start px-4 py-2 rounded-full bg-sky-700"><Text className="text-sm font-bold text-white">Add my own stage</Text></Pressable>
      )}
    </ScrollView>
  );
};
