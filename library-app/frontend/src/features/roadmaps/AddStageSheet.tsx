import React, { useState } from 'react';
import { Linking, Pressable, Text, TextInput, View } from 'react-native';
import { COVERAGE_TEXT, CustomStageResult, customStageError, StageRow } from '../../services/roadmapRepository';
import { RequestForm } from '../requests/RequestForm';

export interface AddStageSheetProps {
  /** Library stages the new one can follow. */
  stages: StageRow[];
  customCount: number;
  onAdd: (title: string, afterStageId: string | null) => Promise<CustomStageResult>;
  onClose: () => void;
}
const MAX = 5;

/** Private stage: name it, pick where it goes, see which library books fit; offers a request when the library has none. */
export const AddStageSheet: React.FC<AddStageSheetProps> = ({ stages, customCount, onAdd, onClose }) => {
  const [title, setTitle] = useState('');
  const [after, setAfter] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CustomStageResult | null>(null);
  const [asking, setAsking] = useState(false);
  const full = customCount >= MAX;
  const libraryStages = stages.filter((s) => !s.custom);

  const submit = async () => {
    if (busy || full) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await onAdd(title.trim(), after));
    } catch (e) {
      setError(customStageError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View testID="add-stage-sheet" className="p-3 rounded-xl border border-slate-300 bg-slate-50 mb-4">
      <Text className="text-sm font-bold text-slate-900">Add my own stage</Text>
      <Text className="text-xs text-slate-500 mb-2">{`Only you can see it. ${customCount} of ${MAX} used.`}</Text>
      {result ? (
        <View>
          <Text testID="add-stage-done" className="text-sm text-slate-900">{`Added "${result.stage.title}". ${COVERAGE_TEXT[result.stage.coverage]}.`}</Text>
          {result.books.map((b) => (
            <Text key={b.id} className="text-xs text-slate-700 mt-1">{`${b.title}${b.year ? ` (${b.year})` : ''}: ${b.available > 0 ? `${b.available} on the shelf` : 'none on the shelf'}`}</Text>
          ))}
          {result.stage.freeResources.map((r) => (
            <Pressable key={r.url} onPress={() => void Linking.openURL(r.url)}><Text className="text-xs text-sky-700 mt-1">{r.label}</Text></Pressable>
          ))}
          {result.request && !asking ? (
            <Pressable testID="add-stage-request" onPress={() => setAsking(true)} className="self-start mt-2 px-3 py-1 rounded-full bg-sky-700"><Text className="text-xs font-bold text-white">Request a book</Text></Pressable>
          ) : null}
          {result.request && asking ? (
            <View className="mt-2"><RequestForm initialTitle={result.request.title} topic={result.request.topic ?? undefined} roadmapStageRef={result.request.roadmapStageRef} onCancel={() => setAsking(false)} /></View>
          ) : null}
          <Pressable testID="add-stage-close" onPress={onClose} className="self-start mt-3"><Text className="text-sm font-bold text-slate-700">Close</Text></Pressable>
        </View>
      ) : (
        <View>
          <TextInput testID="add-stage-title" value={title} onChangeText={setTitle} placeholder="Stage name, e.g. Rust basics" maxLength={60} className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white mb-2" />
          <Text className="text-xs text-slate-600 mb-1">Place it after</Text>
          <View className="flex-row flex-wrap mb-2">
            {[{ id: null as string | null, title: 'The end' }, ...libraryStages].map((s) => (
              <Pressable key={s.id ?? 'end'} testID={`after-${s.id ?? 'end'}`} onPress={() => setAfter(s.id)} className={`px-2 py-1 mr-2 mb-2 rounded-full border ${after === s.id ? 'bg-sky-700 border-sky-700' : 'border-slate-300 bg-white'}`}>
                <Text className={`text-xs ${after === s.id ? 'text-white' : 'text-slate-700'}`} numberOfLines={1}>{s.title}</Text>
              </Pressable>
            ))}
          </View>
          {full ? <Text testID="add-stage-full" className="text-xs text-amber-700 mb-2">You have reached the limit of {MAX} own stages on this roadmap.</Text> : null}
          {error ? <Text testID="add-stage-error" className="text-xs text-red-700 mb-2">{error}</Text> : null}
          <View className="flex-row items-center">
            <Pressable testID="add-stage-submit" onPress={submit} disabled={busy || full || title.trim().length < 2} className={`px-4 py-2 rounded-full ${busy || full || title.trim().length < 2 ? 'bg-slate-300' : 'bg-sky-700'}`}>
              <Text className="text-sm font-bold text-white">{busy ? 'Adding...' : 'Add stage'}</Text>
            </Pressable>
            <Pressable testID="add-stage-cancel" onPress={onClose} className="px-4 py-2"><Text className="text-sm text-slate-500">Cancel</Text></Pressable>
          </View>
        </View>
      )}
    </View>
  );
};
