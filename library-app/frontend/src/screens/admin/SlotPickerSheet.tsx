import React, { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Candidate } from '../../services/shelf/types';
import { Slot } from '../../types';
import { formatSlot } from '../../utils/shelfUtils';
import { LayoutConfig } from '../../types';
import { loadSetupSummary } from '../../services/shelf/shelfRepository';
import { SetupSummary } from '../../services/shelf/types';

interface Props {
  visible: boolean;
  layout: LayoutConfig | null;
  alternatives: Candidate[];
  current: Slot;
  shelfIds: string[];
  maxBay: number;
  maxRow: number;
  onPick: (slot: Slot) => void;
  onClose: () => void;
}

export const Stepper: React.FC<{ label: string; value: number; min: number; max: number; onChange: (v: number) => void }> = ({ label, value, min, max, onChange }) => (
  <View className="flex-row items-center justify-between py-1">
    <Text className="text-sm font-semibold text-slate-700">{label}</Text>
    <View className="flex-row items-center">
      <Pressable accessibilityLabel={`${label} minus`} onPress={() => onChange(Math.max(min, value - 1))} className="w-9 h-9 rounded-full bg-slate-200 items-center justify-center">
        <Text className="text-lg font-black text-slate-800">-</Text>
      </Pressable>
      <Text className="w-10 text-center text-base font-black text-slate-900">{value}</Text>
      <Pressable accessibilityLabel={`${label} plus`} onPress={() => onChange(Math.min(max, value + 1))} className="w-9 h-9 rounded-full bg-slate-200 items-center justify-center">
        <Text className="text-lg font-black text-slate-800">+</Text>
      </Pressable>
    </View>
  </View>
);

/** Lists the allocator's alternatives; below them a manual shelf / bay / row picker. */
export const SlotPickerSheet: React.FC<Props> = ({ visible, layout, alternatives, current, shelfIds, maxBay, maxRow, onPick, onClose }) => {
  const [manual, setManual] = useState<Slot>(current);
  const [geometry, setGeometry] = useState<SetupSummary['shelves']>([]);
  useEffect(() => {
    if (!visible) return;
    setManual(current);
    loadSetupSummary().then((s) => setGeometry(s.shelves)).catch(() => setGeometry([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  // Bays, rows and shelves come from the stored geometry; the props are only the fallback while it loads.
  const geom = geometry.find((g) => g.id === manual.shelfId);
  const shelves = geometry.length ? geometry.map((g) => g.id) : shelfIds;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/40">
        <View className="bg-white rounded-t-xl p-5">
          <View className="flex-row items-center justify-between mb-2">
            <Text className="text-base font-black text-slate-900">Choose another spot</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Text className="text-sm font-bold text-slate-500">Cancel</Text>
            </Pressable>
          </View>
          {alternatives.map((c) => (
            <Pressable key={`${c.slot.shelfId}:${c.slot.bay}:${c.slot.row}`} onPress={() => onPick(c.slot)} className="py-3 border-b border-slate-100">
              <Text className="text-base font-bold text-sky-700">{formatSlot(c.slot, layout)}</Text>
              <Text className="text-xs text-slate-400">{c.reason}</Text>
            </Pressable>
          ))}
          <Text className="text-xs font-bold text-slate-400 mt-4 mb-2">Another shelf</Text>
          <View className="flex-row flex-wrap">
            {shelves.map((id) => (
              <Pressable key={id} onPress={() => setManual({ ...manual, shelfId: id })} className={`px-3 py-1.5 mr-2 mb-2 rounded-full ${manual.shelfId === id ? 'bg-sky-600' : 'bg-slate-200'}`}>
                <Text className={`text-xs font-bold ${manual.shelfId === id ? 'text-white' : 'text-slate-700'}`}>{id}</Text>
              </Pressable>
            ))}
          </View>
          <Stepper label="Bay" value={manual.bay} min={1} max={geom?.bays ?? maxBay} onChange={(bay) => setManual({ ...manual, bay })} />
          <Stepper label="Row" value={manual.row} min={1} max={geom?.rows ?? maxRow} onChange={(row) => setManual({ ...manual, row })} />
          <Pressable onPress={() => onPick(manual)} className="mt-3 py-3 bg-sky-600 rounded-full items-center">
            <Text className="text-sm font-black text-white">Place at {formatSlot(manual, layout)}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};
