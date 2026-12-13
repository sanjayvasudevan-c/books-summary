import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { BookRequest, RequestStatus } from '../../../../services/requestRepository';
import { listAllRequests, requestsCsv, setRequestStatus } from '../../../../services/roadmapAdminApi';
import { errText } from '../session';

const STATUSES: RequestStatus[] = ['open', 'ordered', 'arrived', 'declined'];
type Filter = RequestStatus | 'all';

/** Admin list of book requests, most votes first, with a status and note editor per request and a CSV share. */
export const RequestsAdmin: React.FC = () => {
  const [items, setItems] = useState<BookRequest[]>([]);
  const [filter, setFilter] = useState<Filter>('open');
  const [editing, setEditing] = useState<string | null>(null);
  const [status, setStatus] = useState<RequestStatus>('open');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await listAllRequests());
      setMessage(null);
    } catch (e) {
      setMessage(errText(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const edit = (r: BookRequest) => { setEditing(r.id); setStatus(r.status); setNote(r.adminNote ?? ''); };
  const save = async (r: BookRequest) => {
    try {
      const out = await setRequestStatus(r.id, status, note.trim() || undefined);
      setItems((cur) => cur.map((x) => (x.id === r.id ? { ...x, status, adminNote: out.adminNote ?? x.adminNote } : x)));
      setEditing(null);
      setMessage(`Saved: ${r.title} is now ${status}.`);
    } catch (e) {
      setMessage(errText(e));
    }
  };
  const shown = items.filter((r) => filter === 'all' || r.status === filter);

  return (
    <ScrollView className="flex-1 bg-appBg" contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
      <Text className="text-xs text-slate-500 mb-2">Most voted first. Students see the status and your note.</Text>
      <View className="flex-row flex-wrap mb-2">
        {(['all', ...STATUSES] as Filter[]).map((f) => (
          <Pressable key={f} testID={`filter-${f}`} onPress={() => setFilter(f)} className={`px-3 py-1 mr-2 mb-2 rounded-full ${filter === f ? 'bg-sky-700' : 'bg-white'}`}>
            <Text className={`text-xs font-bold ${filter === f ? 'text-white' : 'text-slate-700'}`}>{f}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable testID="requests-csv" onPress={() => void Share.share({ message: requestsCsv(shown) })} className="self-start mb-3">
        <Text className="text-xs font-bold text-sky-700">Share as CSV</Text>
      </Pressable>
      {message ? <Text testID="requests-message" className="text-xs text-slate-800 mb-2">{message}</Text> : null}
      {loading ? <Text className="text-slate-500">Loading...</Text> : null}
      {!loading && shown.length === 0 ? <Text testID="requests-empty" className="text-xs text-slate-500">No requests here.</Text> : null}
      {shown.map((r) => (
        <View key={r.id} testID={`request-${r.id}`} className="bg-white rounded-xl p-3 mb-2">
          <Text className="text-sm font-bold text-slate-900">{r.title}</Text>
          <Text className="text-xs text-slate-600">{[r.author, r.topic].filter(Boolean).join(' · ') || 'No author or topic'}</Text>
          <Text className="text-xs text-slate-500 mt-1">{`${r.voteCount} ${r.voteCount === 1 ? 'vote' : 'votes'} · ${r.status}${r.adminNote ? ` · ${r.adminNote}` : ''}`}</Text>
          {editing === r.id ? (
            <View className="mt-2">
              <View className="flex-row flex-wrap">
                {STATUSES.map((s) => (
                  <Pressable key={s} testID={`set-${s}`} onPress={() => setStatus(s)} className={`px-3 py-1 mr-2 mb-2 rounded-full border ${status === s ? 'bg-sky-700 border-sky-700' : 'border-slate-300'}`}>
                    <Text className={`text-xs ${status === s ? 'text-white' : 'text-slate-700'}`}>{s}</Text>
                  </Pressable>
                ))}
              </View>
              <TextInput testID="request-note" value={note} onChangeText={setNote} placeholder="Note for students (optional)" maxLength={300} className="border border-slate-300 rounded-lg px-3 py-2 text-sm mb-2" />
              <View className="flex-row items-center">
                <Pressable testID="request-save" onPress={() => void save(r)} className="px-4 py-2 rounded-full bg-emerald-600"><Text className="text-sm font-bold text-white">Save</Text></Pressable>
                <Pressable testID="request-cancel" onPress={() => setEditing(null)} className="px-4 py-2"><Text className="text-sm text-slate-500">Cancel</Text></Pressable>
              </View>
            </View>
          ) : (
            <Pressable testID={`edit-${r.id}`} onPress={() => edit(r)} className="self-start mt-2"><Text className="text-xs font-bold text-sky-700">Change status</Text></Pressable>
          )}
        </View>
      ))}
    </ScrollView>
  );
};
