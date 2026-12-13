import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { createRequest, requestError } from '../../services/requestRepository';

export interface RequestFormProps {
  /** Pre-filled book title (for example the stage name of a roadmap gap). */
  initialTitle?: string;
  topic?: string;
  roadmapStageRef?: string;
  onDone?: (r: { id: string; duplicate: boolean; voteCount: number }) => void;
  onCancel?: () => void;
}

/** Plain form: title and optional author. The server dedupes (a repeat counts as a vote) and refuses books the library holds. */
export const RequestForm: React.FC<RequestFormProps> = ({ initialTitle = '', topic, roadmapStageRef, onDone, onCancel }) => {
  const [title, setTitle] = useState(initialTitle);
  const [author, setAuthor] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const r = await createRequest({ title: title.trim(), ...(author.trim() ? { author: author.trim() } : {}), ...(topic ? { topic } : {}), ...(roadmapStageRef ? { roadmapStageRef } : {}) });
      setMessage(r.duplicate ? 'Someone already asked for this book. Your vote was added.' : 'Request sent. Thank you.');
      onDone?.(r);
    } catch (e) {
      setMessage(requestError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="p-3 rounded-xl border border-slate-200 bg-white">
      <Text className="text-sm font-bold text-slate-900 mb-2">Request a book</Text>
      <TextInput testID="request-title" value={title} onChangeText={setTitle} placeholder="Book title" maxLength={120} className="border border-slate-300 rounded-lg px-3 py-2 text-sm mb-2" />
      <TextInput testID="request-author" value={author} onChangeText={setAuthor} placeholder="Author (optional)" maxLength={80} className="border border-slate-300 rounded-lg px-3 py-2 text-sm mb-2" />
      <View className="flex-row items-center">
        <Pressable testID="request-submit" onPress={submit} disabled={busy || title.trim().length < 2} className={`px-4 py-2 rounded-full ${busy || title.trim().length < 2 ? 'bg-slate-300' : 'bg-sky-700'}`}>
          <Text className="text-sm font-bold text-white">{busy ? 'Sending...' : 'Send request'}</Text>
        </Pressable>
        {onCancel ? (
          <Pressable testID="request-cancel" onPress={onCancel} className="px-4 py-2"><Text className="text-sm text-slate-500">Close</Text></Pressable>
        ) : null}
      </View>
      {message ? <Text testID="request-message" className="text-xs text-slate-700 mt-2">{message}</Text> : null}
    </View>
  );
};
