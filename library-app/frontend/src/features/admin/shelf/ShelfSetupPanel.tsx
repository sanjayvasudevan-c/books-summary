import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { applyRangeSuggestion, dismissSuggestion, loadSetupSummary } from '../../../services/shelf/shelfRepository';
import { RangeSuggestion, SetupSummary } from '../../../services/shelf/types';

/** Read-only view of the shelf geometry and fill, plus the rule-change suggestions the admin may apply. */
export const ShelfSetupPanel: React.FC = () => {
  const [summary, setSummary] = useState<SetupSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setSummary(await loadSetupSummary());
      setError(null);
    } catch (e) {
      setError(`Could not load shelf setup: ${(e as Error).message}`);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const act = async (s: RangeSuggestion, action: 'apply' | 'dismiss') => {
    if (busyId) return;
    setBusyId(s.id);
    try {
      if (action === 'apply') await applyRangeSuggestion(s);
      else await dismissSuggestion(s.id);
      setSummary((cur) => (cur ? { ...cur, suggestions: cur.suggestions.filter((x) => x.id !== s.id) } : cur));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  if (error && !summary) return <Text className="text-sm text-red-600">{error}</Text>;
  if (!summary) return <ActivityIndicator />;

  return (
    <View>
      {error ? <Text className="text-xs text-red-600 mb-2">{error}</Text> : null}
      {summary.suggestions.map((s) => (
        <View key={s.id} className="bg-amber-50 rounded-lg p-3 mb-3">
          <Text className="text-sm font-bold text-slate-900">{s.text}</Text>
          <Text className="text-xs text-slate-500 mt-0.5">Librarians chose this bay {s.count} times in the last 30 days.</Text>
          <View className="flex-row mt-2">
            <Pressable onPress={() => act(s, 'apply')} className="px-4 py-2 bg-sky-600 rounded-full mr-2">
              <Text className="text-xs font-black text-white">Apply</Text>
            </Pressable>
            <Pressable onPress={() => act(s, 'dismiss')} className="px-4 py-2">
              <Text className="text-xs font-bold text-slate-500">Dismiss</Text>
            </Pressable>
          </View>
        </View>
      ))}
      {summary.shelves.map((sh) => (
        <View key={sh.id} className="py-2 border-b border-slate-100">
          <Text className="text-sm font-bold text-slate-900">{sh.label}</Text>
          <Text className="text-xs text-slate-500">{`${sh.bays} bays x ${sh.rows} rows x ${sh.slotCapacity} copies`}</Text>
          <Text className="text-xs text-slate-400">{`${sh.placed} of ${sh.capacity} placed (${sh.fillPct}%)`}</Text>
        </View>
      ))}
      {summary.lastRun ? (
        <Text className="text-xs text-slate-400 mt-3">{`Last placement run: ${summary.lastRun.id}${summary.lastRun.createdAt ? ` (${summary.lastRun.createdAt.slice(0, 10)})` : ''}`}</Text>
      ) : null}
      <Text className="text-xs text-slate-400 mt-2">
        Shelf sizes and the department table are edited in seed/shelf-config.json and applied with seed_placement.py.
      </Text>
    </View>
  );
};
