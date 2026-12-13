import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Share, Text, View } from 'react-native';
import { getInsights, Insights, insightsCsv, recomputeRoadmaps } from '../../../../services/roadmapAdminApi';
import { errText } from '../session';

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <View className="bg-white rounded-xl p-3 mb-3">
    <Text className="text-sm font-bold text-slate-900 mb-1">{title}</Text>
    {children}
  </View>
);

/** What students looked for and did not find, roadmap stages the library covers badly, request totals; recompute suggestions. */
export const InsightsScreen: React.FC = () => {
  const [data, setData] = useState<Insights | null>(null);
  const [weeks, setWeeks] = useState(8);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await getInsights(weeks));
    } catch (e) {
      setMessage(errText(e));
    }
  }, [weeks]);
  useEffect(() => { void load(); }, [load]);

  const recompute = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await recomputeRoadmaps();
      setMessage(r.skipped ? 'Not recomputed: publish the catalog pack first.' : `Recomputed ${r.roadmaps.length} roadmap(s); ${r.changed ?? 0} changed. Publish pending packs to show students.`);
      await load();
    } catch (e) {
      setMessage(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-appBg" contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
      <View className="flex-row mb-3">
        {[4, 8, 26].map((w) => (
          <Pressable key={w} testID={`weeks-${w}`} onPress={() => setWeeks(w)} className={`px-3 py-1 mr-2 rounded-full ${weeks === w ? 'bg-sky-700' : 'bg-white'}`}>
            <Text className={`text-xs font-bold ${weeks === w ? 'text-white' : 'text-slate-700'}`}>{`${w} weeks`}</Text>
          </Pressable>
        ))}
      </View>
      {message ? <Text testID="insights-message" className="text-xs text-slate-800 mb-2">{message}</Text> : null}
      {!data ? <Text className="text-slate-500">Loading...</Text> : (
        <View>
          <Section title="Requests">
            <Text testID="insights-requests" className="text-xs text-slate-700">
              {`${data.requests.total} total. ${Object.entries(data.requests.byStatus).map(([k, v]) => `${v} ${k}`).join(', ') || 'None yet'}`}
            </Text>
          </Section>
          <Section title="Searches with no result">
            {data.misses.length === 0 ? <Text className="text-xs text-slate-500">None recorded.</Text> : data.misses.slice(0, 20).map((m) => (
              <Text key={m.term} className="text-xs text-slate-700">{`${m.term}: ${m.count}`}</Text>
            ))}
          </Section>
          <Section title="Wanted but not held">
            {data.notHeld.length === 0 ? <Text className="text-xs text-slate-500">None recorded.</Text> : data.notHeld.slice(0, 20).map((m) => (
              <Text key={m.term} className="text-xs text-slate-700">{`${m.term}: ${m.count}`}</Text>
            ))}
          </Section>
          <Section title="Roadmap gaps">
            {data.roadmapGaps.length === 0 ? <Text className="text-xs text-slate-500">No gaps.</Text> : data.roadmapGaps.map((g) => (
              <Text key={`${g.roadmapId}/${g.stageId}`} testID={`gap-${g.roadmapId}-${g.stageId}`} className="text-xs text-slate-700">{`${g.roadmap} / ${g.stage}: ${g.coverage}`}</Text>
            ))}
          </Section>
          <Pressable testID="insights-csv" onPress={() => void Share.share({ message: insightsCsv(data) })} className="self-start mb-3"><Text className="text-xs font-bold text-sky-700">Share as CSV</Text></Pressable>
        </View>
      )}
      <Pressable testID="recompute" onPress={() => void recompute()} disabled={busy} className={`py-2.5 rounded-full items-center ${busy ? 'bg-slate-300' : 'bg-emerald-600'}`}>
        <Text className="text-sm font-bold text-white">{busy ? 'Recomputing...' : 'Recompute book suggestions now'}</Text>
      </Pressable>
    </ScrollView>
  );
};
