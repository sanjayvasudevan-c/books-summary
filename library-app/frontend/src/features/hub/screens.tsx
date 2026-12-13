import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { MiniMarkdown } from '../../cms/MiniMarkdown';
import { Hub, listenLabel, Post, postsOf, sortEvents } from '../../services/hubRepository';
import { useStack } from '../nav/SimpleStack';
import { Card, Empty, ExtLink, Heading } from './parts';
import { useHub } from './useHub';

const clubName = (hub: Hub, id: string) => hub.clubs.find((c) => c.id === id)?.name ?? '';
const when = (iso?: string) => (iso ? iso.replace('T', ' ').slice(0, 16) : '');

const Loading: React.FC = () => <Text className="p-4 text-slate-500">Loading...</Text>;

export const ClubsList: React.FC = () => {
  const stack = useStack();
  const hub = useHub();
  if (!hub) return <Loading />;
  return (
    <ScrollView className="flex-1 bg-white" contentContainerStyle={{ padding: 16 }}>
      <View className="flex-row mb-3">
        <Text testID="go-articles" onPress={() => stack.push('article')} className="text-sm font-bold text-sky-700 mr-4">Articles</Text>
        <Text testID="go-episodes" onPress={() => stack.push('episode')} className="text-sm font-bold text-sky-700 mr-4">Podcasts</Text>
        <Text testID="go-events" onPress={() => stack.push('events')} className="text-sm font-bold text-sky-700">Events</Text>
      </View>
      {hub.clubs.length === 0 ? <Empty text="No clubs have been published yet." /> : null}
      {hub.clubs.map((c) => (
        <Card key={c.id} testID={`club-${c.id}`} title={c.name} sub={c.tagline} sample={c.sample} onPress={() => stack.push('club', { id: c.id })} />
      ))}
    </ScrollView>
  );
};

const PostRow: React.FC<{ hub: Hub; p: Post; route: string }> = ({ hub, p, route }) => {
  const stack = useStack();
  const sub = [clubName(hub, p.clubId), p.kind === 'event' ? when(p.eventAt) : p.excerpt].filter(Boolean).join(' - ');
  return <Card testID={`post-${p.id}`} title={p.title} sub={sub} sample={p.sample} onPress={() => stack.push(route, { id: p.id })} />;
};

export const ClubScreen: React.FC<{ id?: string }> = ({ id }) => {
  const hub = useHub();
  if (!id) return <ClubsList />;
  if (!hub) return <Loading />;
  const club = hub.clubs.find((c) => c.id === id);
  if (!club) return <Empty text="This club is not available." />;
  const events = sortEvents(postsOf(hub, 'event', id)).upcoming;
  return (
    <ScrollView className="flex-1 bg-white" contentContainerStyle={{ padding: 16 }}>
      <Text className="text-xl font-black text-slate-900">{club.name}</Text>
      {club.tagline ? <Text className="text-sm text-slate-600 mt-1">{club.tagline}</Text> : null}
      <Text className="text-sm text-slate-800 mt-3">{club.description}</Text>
      {club.links.map((l) => <ExtLink key={l.url} testID={`link-${l.label}`} label={l.label} url={l.url} />)}
      {club.contactEmail ? <Text className="text-xs text-slate-500 mt-1">{`Contact: ${club.contactEmail}`}</Text> : null}
      <Heading text="Articles" />
      {postsOf(hub, 'article', id).length === 0 ? <Text className="text-xs text-slate-500">None yet.</Text> : null}
      {postsOf(hub, 'article', id).map((p) => <PostRow key={p.id} hub={hub} p={p} route="article" />)}
      <Heading text="Podcast episodes" />
      {postsOf(hub, 'podcast', id).length === 0 ? <Text className="text-xs text-slate-500">None yet.</Text> : null}
      {postsOf(hub, 'podcast', id).map((p) => <PostRow key={p.id} hub={hub} p={p} route="episode" />)}
      <Heading text="Upcoming events" />
      {events.length === 0 ? <Text className="text-xs text-slate-500">None yet.</Text> : null}
      {events.map((p) => <PostRow key={p.id} hub={hub} p={p} route="events" />)}
    </ScrollView>
  );
};

const LinkedBooks: React.FC<{ ids: string[] }> = ({ ids }) => {
  const stack = useStack();
  if (ids.length === 0) return null;
  return (
    <View>
      <Heading text="Books mentioned" />
      {ids.map((t) => (
        <Text key={t} testID={`book-${t}`} onPress={() => stack.push('title', { id: t })} className="text-sm text-sky-700 py-1">{`Open book ${t}`}</Text>
      ))}
    </View>
  );
};

/** One article, or the list of all articles when no id is given. */
export const ArticleScreen: React.FC<{ id?: string }> = ({ id }) => {
  const hub = useHub();
  if (!hub) return <Loading />;
  if (!id) {
    const all = postsOf(hub, 'article');
    return (
      <ScrollView className="flex-1 bg-white" contentContainerStyle={{ padding: 16 }}>
        {all.length === 0 ? <Empty text="No articles have been published yet." /> : null}
        {all.map((p) => <PostRow key={p.id} hub={hub} p={p} route="article" />)}
      </ScrollView>
    );
  }
  const p = hub.posts.find((x) => x.id === id && x.kind === 'article');
  if (!p) return <Empty text="This article is not available." />;
  return (
    <ScrollView className="flex-1 bg-white" contentContainerStyle={{ padding: 16 }}>
      <Text className="text-xl font-black text-slate-900">{p.title}</Text>
      <Text className="text-xs text-slate-500 mt-1 mb-3">{[clubName(hub, p.clubId), p.sample ? 'sample' : ''].filter(Boolean).join(' - ')}</Text>
      <MiniMarkdown source={p.body ?? ''} />
      {p.topics.length ? <Text className="text-xs text-slate-500 mt-3">{`Topics: ${p.topics.join(', ')}`}</Text> : null}
      <LinkedBooks ids={p.linkedTitleIds} />
    </ScrollView>
  );
};

/** One podcast episode (notes and an external listen link; no hosted audio), or the list of episodes. */
export const EpisodeScreen: React.FC<{ id?: string }> = ({ id }) => {
  const hub = useHub();
  if (!hub) return <Loading />;
  if (!id) {
    const all = postsOf(hub, 'podcast');
    return (
      <ScrollView className="flex-1 bg-white" contentContainerStyle={{ padding: 16 }}>
        {all.length === 0 ? <Empty text="No podcast episodes have been published yet." /> : null}
        {all.map((p) => <PostRow key={p.id} hub={hub} p={p} route="episode" />)}
      </ScrollView>
    );
  }
  const p = hub.posts.find((x) => x.id === id && x.kind === 'podcast');
  if (!p) return <Empty text="This episode is not available." />;
  return (
    <ScrollView className="flex-1 bg-white" contentContainerStyle={{ padding: 16 }}>
      <Text className="text-xl font-black text-slate-900">{p.title}</Text>
      <Text className="text-xs text-slate-500 mt-1">{[clubName(hub, p.clubId), p.durationMin ? `${p.durationMin} min` : '', p.sample ? 'sample' : ''].filter(Boolean).join(' - ')}</Text>
      {p.audioUrl ? <ExtLink testID="listen" label={listenLabel(p.audioUrl)} url={p.audioUrl} /> : null}
      <Text className="text-sm text-slate-800 mt-2 mb-2">{p.excerpt}</Text>
      {p.showNotes ? <MiniMarkdown source={p.showNotes} /> : null}
      <LinkedBooks ids={p.linkedTitleIds} />
    </ScrollView>
  );
};

export const EventsScreen: React.FC = () => {
  const hub = useHub();
  if (!hub) return <Loading />;
  const { upcoming, past } = sortEvents(postsOf(hub, 'event'));
  const Row: React.FC<{ p: Post }> = ({ p }) => (
    <View testID={`event-${p.id}`} className="p-3 rounded-xl border border-slate-200 mb-2">
      <Text className="text-sm font-bold text-slate-900">{p.title}</Text>
      <Text className="text-xs text-slate-600 mt-1">{[when(p.eventAt), p.venue, clubName(hub, p.clubId)].filter(Boolean).join(' - ')}</Text>
      {p.excerpt ? <Text className="text-xs text-slate-500 mt-1">{p.excerpt}</Text> : null}
      {p.linkUrl ? <ExtLink label="More details" url={p.linkUrl} /> : null}
      {p.sample ? <Text className="text-xs text-amber-700">sample</Text> : null}
    </View>
  );
  return (
    <ScrollView className="flex-1 bg-white" contentContainerStyle={{ padding: 16 }}>
      {upcoming.length === 0 && past.length === 0 ? <Empty text="No events have been published yet." /> : null}
      {upcoming.length ? <Heading text="Upcoming" /> : null}
      {upcoming.map((p) => <Row key={p.id} p={p} />)}
      {past.length ? <Heading text="Past" /> : null}
      {past.map((p) => <Row key={p.id} p={p} />)}
    </ScrollView>
  );
};
