import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { listWeeks, loadIssue, WeeklyIssue, WeeklyItem } from '../../services/weeklyRepository';
import { useStack } from '../nav/SimpleStack';
import { Card, Empty, ExtLink, Heading } from '../hub/parts';

const Item: React.FC<{ it: WeeklyItem }> = ({ it }) => {
  const stack = useStack();
  const meta = it.kind === 'repo'
    ? [it.source, it.repoLanguage, it.repoStars ? `${it.repoStars} stars` : '', it.repoLicense].filter(Boolean).join(' - ')
    : it.source;
  return (
    <View testID={`weekly-item-${it.kind}`} className="p-3 rounded-xl border border-slate-200 mb-2">
      <Text className="text-xs text-slate-500">{it.kind === 'repo' ? 'Repository' : 'Read'}</Text>
      <ExtLink label={it.title} url={it.url} />
      <Text className="text-sm text-slate-800">{it.note}</Text>
      <Text className="text-xs text-slate-500 mt-1">{meta}</Text>
      {it.linkedTitleIds.map((t) => (
        <Text key={t} onPress={() => stack.push('title', { id: t })} className="text-xs text-sky-700 mt-1">{`Related book ${t}`}</Text>
      ))}
    </View>
  );
};

/** The latest issue plus an archive list of earlier weeks. `week` opens a specific issue. */
export const TechWeeklyScreen: React.FC<{ week?: string }> = ({ week }) => {
  const [weeks, setWeeks] = useState<string[] | null>(null);
  const [current, setCurrent] = useState<string | null>(week ?? null);
  const [issue, setIssue] = useState<WeeklyIssue | null | undefined>(undefined);

  useEffect(() => {
    let on = true;
    listWeeks().then((w) => {
      if (!on) return;
      setWeeks(w);
      setCurrent((c) => c ?? w[0] ?? null);
    });
    return () => {
      on = false;
    };
  }, []);

  useEffect(() => {
    if (!current) {
      setIssue(weeks && weeks.length === 0 ? null : undefined);
      return;
    }
    let on = true;
    setIssue(undefined);
    loadIssue(current).then((i) => on && setIssue(i));
    return () => {
      on = false;
    };
  }, [current, weeks]);

  if (issue === undefined) return <Text className="p-4 text-slate-500">Loading...</Text>;
  const archive = (weeks ?? []).filter((w) => w !== current);
  return (
    <ScrollView className="flex-1 bg-white" contentContainerStyle={{ padding: 16 }}>
      {issue ? (
        <View>
          <Text className="text-xl font-black text-slate-900">{issue.title}</Text>
          <Text className="text-xs text-slate-500 mt-1">{`${issue.week}${issue.sample ? ' - sample issue' : ''}`}</Text>
          {issue.intro ? <Text className="text-sm text-slate-700 mt-2">{issue.intro}</Text> : null}
          <Heading text="Reads" />
          {issue.items.filter((i) => i.kind === 'news').map((i) => <Item key={i.url} it={i} />)}
          <Heading text="Repositories" />
          {issue.items.filter((i) => i.kind === 'repo').map((i) => <Item key={i.url} it={i} />)}
        </View>
      ) : (
        <Empty text="No Tech Weekly issue has been published yet." />
      )}
      {archive.length > 0 ? <Heading text="Archive" /> : null}
      {archive.map((w) => <Card key={w} testID={`archive-${w}`} title={w} onPress={() => setCurrent(w)} />)}
    </ScrollView>
  );
};
