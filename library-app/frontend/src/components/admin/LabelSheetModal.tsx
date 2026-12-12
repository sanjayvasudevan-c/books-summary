import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { CloseXIcon } from '../icons/AdminIcons';
import { useCatalog } from '../../hooks/useCatalog';
import { LibraryApiService } from '../../services/api';
import { buildLabelSheetHtml, selectLabelItems } from '../../services/labels/labelSheet';
import { printLabelSheet } from '../../services/labels/printLabels';

interface LabelSheetModalProps {
  visible: boolean;
  onClose: () => void;
}

export const LabelSheetModal: React.FC<LabelSheetModalProps> = ({ visible, onClose }) => {
  const { catalog } = useCatalog();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [dept, setDept] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const generate = async () => {
    setNotice('');
    const accFrom = parseInt(from, 10);
    const accTo = parseInt(to, 10);
    if (!dept && !(accFrom > 0 && accTo >= accFrom)) {
      setNotice('Enter a valid accession range, or pick a department.');
      return;
    }
    setBusy(true);
    try {
      const { items, truncated } = await selectLabelItems(
        LibraryApiService,
        dept ? { department: dept } : { accFrom, accTo }
      );
      if (items.length === 0) {
        setNotice('No copies found for that selection.');
        return;
      }
      const html = buildLabelSheetHtml(items);
      const first = items[0].accNo;
      const last = items[items.length - 1].accNo;
      const res = await printLabelSheet(html, `labels-${first}-${last}`);
      const cut = truncated ? ' Limited to 480 labels per sheet; narrow the range for the rest.' : '';
      setNotice(
        res.where === 'file'
          ? `Saved ${items.length} labels to ${res.path}.${cut}`
          : `Opened ${items.length} labels for printing.${cut}`
      );
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Could not create the label sheet.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 bg-slate-900/50 items-center justify-center px-5">
        <Pressable onPress={(e) => e.stopPropagation()} className="w-full max-w-md">
          <View className="mb-3 items-start">
            <Pressable onPress={onClose} className="w-9 h-9 rounded-full bg-slate-400/40 items-center justify-center">
              <CloseXIcon color="#ffffff" />
            </Pressable>
          </View>
          <View className="bg-white rounded-xl p-5 shadow-2xl max-h-[80%]">
            <Text className="text-lg font-black text-slate-900 mb-3">Print QR labels</Text>
            <Text className="text-xs font-bold text-slate-600 mb-1.5 uppercase tracking-wide">Accession range</Text>
            <View className="flex-row mb-3">
              <TextInput
                placeholder="From"
                placeholderTextColor="#94a3b8"
                keyboardType="number-pad"
                value={from}
                onChangeText={(t) => {
                  setFrom(t);
                  setDept(null);
                }}
                className="flex-1 bg-slate-100 text-slate-900 px-4 py-3 rounded-lg text-sm mr-2"
              />
              <TextInput
                placeholder="To"
                placeholderTextColor="#94a3b8"
                keyboardType="number-pad"
                value={to}
                onChangeText={(t) => {
                  setTo(t);
                  setDept(null);
                }}
                className="flex-1 bg-slate-100 text-slate-900 px-4 py-3 rounded-lg text-sm"
              />
            </View>
            <Text className="text-xs font-bold text-slate-600 mb-1.5 uppercase tracking-wide">Or a department</Text>
            <ScrollView className="max-h-40 mb-3" showsVerticalScrollIndicator={false}>
              <View className="flex-row flex-wrap">
                {(catalog?.departments ?? []).map((d) => (
                  <Pressable
                    key={d}
                    onPress={() => setDept(dept === d ? null : d)}
                    className={`px-3 py-1.5 rounded-full mr-2 mb-2 ${dept === d ? 'bg-slate-900' : 'bg-slate-100'}`}
                  >
                    <Text className={`text-xs font-semibold ${dept === d ? 'text-white' : 'text-slate-700'}`}>{d}</Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
            {notice ? <Text className="text-xs text-slate-600 mb-3">{notice}</Text> : null}
            <Pressable
              onPress={generate}
              disabled={busy}
              style={({ pressed }) => [{ opacity: pressed || busy ? 0.65 : 1 }]}
              className="bg-slate-900 rounded-lg py-3 items-center"
            >
              <Text className="text-sm font-bold text-white">{busy ? 'Preparing...' : 'Generate sheet'}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};
