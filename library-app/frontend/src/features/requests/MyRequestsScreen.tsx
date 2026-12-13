import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { BookRequest, listMyRequests, listTopRequests, requestError, voteRequest } from '../../services/requestRepository';
import { RequestForm } from './RequestForm';

const STATUS_TEXT: Record<string, string> = { open: 'Open', ordered: 'Ordered', arrived: 'Arrived in the library', declined: 'Declined' };

const Row: React.FC<{ r: BookRequest; canVote: boolean; voted: boolean; onVote: (id: string) => void }> = ({ r, canVote, voted, onVote }) => (
  <View testID={`req-${r.id}`} className="p-3 mb-2 rounded-xl border border-slate-200 bg-white">
    <Text className="text-sm font-bold text-slate-900">{r.title}</Text>
    {r.author ? <Text className="text-xs text-slate-600">{r.author}</Text> : null}
    <Text className="text-xs text-slate-500 mt-1">{`${STATUS_TEXT[r.status]} · ${r.voteCount} ${r.voteCount === 1 ? 'vote' : 'votes'}`}</Text>
    {r.adminNote ? <Text className="text-xs text-slate-700 mt-1">{`Librarian: ${r.adminNote}`}</Text> : null}
    {canVote && r.status === 'open' ? (
      <Pressable testID={`vote-${r.id}`} onPress={() => onVote(r.id)} disabled={voted} className={`self-start mt-2 px-3 py-1 rounded-full ${voted ? 'bg-slate-200' : 'bg-sky-700'}`}>
        <Text className={`text-xs font-bold ${voted ? 'text-slate-500' : 'text-white'}`}>{voted ? 'Voted' : 'Vote'}</Text>
      </Pressable>
    ) : null}
  </View>
);

/** Own requests and the top-voted open ones (at most 30 each, no live listener), a vote button and the request form. */
export const MyRequestsScreen: React.FC = () => {
  const [mine, setMine] = useState<BookRequest[]>([]);
  const [top, setTop] = useState<BookRequest[]>([]);
  const [voted, setVoted] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [a, b] = await Promise.allSettled([listMyRequests(), listTopRequests()]);
    if (a.status === 'fulfilled') setMine(a.value);
    if (b.status === 'fulfilled') setTop(b.value);
    setError(a.status === 'rejected' && b.status === 'rejected' ? 'Could not load requests. Pull to try again later.' : null);
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const vote = async (id: string) => {
    try {
      const r = await voteRequest(id);
      setVoted((v) => ({ ...v, [id]: true }));
      setTop((t) => t.map((x) => (x.id === id ? { ...x, voteCount: r.voteCount } : x)));
      setMine((m) => m.map((x) => (x.id === id ? { ...x, voteCount: r.voteCount } : x)));
      setError(null);
    } catch (e) {
      if ((e as { code?: string })?.code === 'already_voted') setVoted((v) => ({ ...v, [id]: true }));
      setError(requestError(e));
    }
  };

  const mineIds = new Set(mine.map((r) => r.id));
  const others = top.filter((r) => !mineIds.has(r.id));

  return (
    <ScrollView className="flex-1 bg-white" contentContainerStyle={{ padding: 16, paddingBottom: 80 }}>
      <Text className="text-xs text-slate-500 mb-3">Ask the library for a book it does not have. Other students can vote; the librarian reads the most voted first.</Text>
      {showForm ? (
        <View className="mb-4"><RequestForm onDone={() => void load()} onCancel={() => setShowForm(false)} /></View>
      ) : (
        <Pressable testID="new-request" onPress={() => setShowForm(true)} className="self-start mb-4 px-4 py-2 rounded-full bg-sky-700">
          <Text className="text-sm font-bold text-white">Request a book</Text>
        </Pressable>
      )}
      {error ? <Text testID="requests-error" className="text-xs text-red-700 mb-2">{error}</Text> : null}
      {loading ? <Text className="text-slate-500">Loading...</Text> : null}
      <Text className="text-sm font-bold text-slate-900 mb-2">My requests</Text>
      {!loading && mine.length === 0 ? <Text testID="mine-empty" className="text-xs text-slate-500 mb-3">You have not requested a book yet.</Text> : null}
      {mine.map((r) => <Row key={r.id} r={r} canVote={false} voted onVote={vote} />)}
      <Text className="text-sm font-bold text-slate-900 mt-3 mb-2">Most wanted</Text>
      {!loading && others.length === 0 ? <Text testID="top-empty" className="text-xs text-slate-500">No other open requests.</Text> : null}
      {others.map((r) => <Row key={r.id} r={r} canVote voted={!!voted[r.id]} onVote={vote} />)}
    </ScrollView>
  );
};
