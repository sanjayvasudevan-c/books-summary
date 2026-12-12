import React, { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Book, Slot } from '../../../types';
import { AuditDiff, AuditResult, commitAudit, diffAudit, loadSlotCopies } from '../../../services/shelf/shelfAudit';
import { loadSetupSummary } from '../../../services/shelf/shelfRepository';
import { SetupSummary } from '../../../services/shelf/types';
import { Stepper } from '../../../screens/admin/SlotPickerSheet';
import { formatSlot } from '../../../utils/shelfUtils';

/** Check one shelf slot: scan or type what is on the shelf, compare with the records, save. */
export const ShelfAuditPanel: React.FC = () => {
  const [shelves, setShelves] = useState<SetupSummary['shelves']>([]);
  const [slot, setSlot] = useState<Slot>({ shelfId: 'SH-CS-1', bay: 1, row: 1 });
  const [expected, setExpected] = useState<Book[] | null>(null);
  const [text, setText] = useState('');
  const [diff, setDiff] = useState<AuditDiff | null>(null);
  const [moves, setMoves] = useState<string[]>([]);
  const [result, setResult] = useState<AuditResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadSetupSummary()
      .then((s) => {
        setShelves(s.shelves);
        if (s.shelves[0]) setSlot((cur) => ({ ...cur, shelfId: s.shelves[0].id }));
      })
      .catch(() => setShelves([]));
  }, []);

  const geom = shelves.find((s) => s.id === slot.shelfId);
  const titleOf = (id: string) => expected?.find((b) => b.id === id)?.title ?? id;
  const resetRun = () => {
    setDiff(null);
    setMoves([]);
    setResult(null);
  };

  const load = async () => {
    setError(null);
    resetRun();
    try {
      setExpected(await loadSlotCopies(slot));
    } catch (e) {
      setError(`Could not load this shelf: ${(e as Error).message}`);
    }
  };

  const compare = () => {
    const scanned = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    setDiff(diffAudit((expected ?? []).map((b) => ({ id: b.id, title: b.title })), scanned));
    setMoves([]);
    setResult(null);
  };

  const save = async () => {
    if (!diff || busy) return;
    setBusy(true);
    try {
      setResult(await commitAudit(slot, diff, { moveExtras: moves }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <View className="flex-row flex-wrap mb-1">
        {shelves.map((s) => (
          <Pressable key={s.id} onPress={() => { setSlot({ ...slot, shelfId: s.id }); setExpected(null); resetRun(); }} className={`px-3 py-1.5 mr-2 mb-2 rounded-full ${slot.shelfId === s.id ? 'bg-sky-600' : 'bg-slate-200'}`}>
            <Text className={`text-xs font-bold ${slot.shelfId === s.id ? 'text-white' : 'text-slate-700'}`}>{s.label}</Text>
          </Pressable>
        ))}
      </View>
      <Stepper label="Bay" value={slot.bay} min={1} max={geom?.bays ?? 17} onChange={(bay) => { setSlot({ ...slot, bay }); setExpected(null); resetRun(); }} />
      <Stepper label="Row" value={slot.row} min={1} max={geom?.rows ?? 7} onChange={(row) => { setSlot({ ...slot, row }); setExpected(null); resetRun(); }} />
      <Pressable onPress={load} className="mt-2 py-2.5 bg-slate-900 rounded-full items-center">
        <Text className="text-sm font-bold text-white">Load shelf</Text>
      </Pressable>
      {error ? <Text className="text-xs text-red-600 mt-2">{error}</Text> : null}

      {expected ? (
        <View className="mt-3">
          <Text className="text-xs text-slate-500 mb-2">{`${formatSlot(slot)}: ${expected.length} copies recorded`}</Text>
          <TextInput
            multiline
            value={text}
            onChangeText={setText}
            placeholder="Scan or type accession numbers, one per line"
            placeholderTextColor="#94a3b8"
            className="bg-slate-100 text-slate-900 px-3 py-2 rounded-lg text-sm min-h-[80px]"
          />
          <Pressable onPress={compare} className="mt-2 py-2.5 bg-sky-600 rounded-full items-center">
            <Text className="text-sm font-bold text-white">Compare</Text>
          </Pressable>
        </View>
      ) : null}

      {diff ? (
        <View className="mt-4">
          <Text className="text-sm font-bold text-slate-900">{`Present (${diff.present.length})`}</Text>
          {diff.present.map((id) => <Text key={id} className="text-xs text-slate-500">{titleOf(id)}</Text>)}
          <Text className="text-sm font-bold text-slate-900 mt-3">{`Missing (${diff.missing.length})`}</Text>
          {diff.missing.map((id) => <Text key={id} className="text-xs text-amber-700">{titleOf(id)}</Text>)}
          <Text className="text-sm font-bold text-slate-900 mt-3">{`Not recorded here (${diff.extra.length})`}</Text>
          {diff.extra.map((id) => (
            <View key={id} className="flex-row items-center justify-between py-1">
              <Text className="text-xs text-slate-700">{id}</Text>
              <Pressable onPress={() => setMoves((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))}>
                <Text className="text-xs font-bold text-sky-700">{moves.includes(id) ? 'Will move' : 'Move record here'}</Text>
              </Pressable>
            </View>
          ))}
          {diff.invalid.length ? <Text className="text-xs text-slate-400 mt-2">{`Not understood: ${diff.invalid.join(', ')}`}</Text> : null}
          {diff.duplicates.length ? <Text className="text-xs text-slate-400 mt-1">{`Scanned twice: ${diff.duplicates.join(', ')}`}</Text> : null}
          <Pressable onPress={save} className="mt-3 py-2.5 bg-slate-900 rounded-full items-center">
            <Text className="text-sm font-bold text-white">Save audit</Text>
          </Pressable>
        </View>
      ) : null}

      {result ? (
        <View className="mt-3">
          <Text className="text-xs font-bold text-slate-700">{`Saved: ${result.seen} seen, ${result.moved.length} moved`}</Text>
          {result.failed.map((f) => <Text key={f.id} className="text-xs text-red-600">{`${f.id}: ${f.reason}`}</Text>)}
        </View>
      ) : null}
    </View>
  );
};
