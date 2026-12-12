import React, { useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Map3DView } from '../../components/Map3DView';
import { ChevronLeftIcon, CloseXIcon } from '../../components/icons/AdminIcons';
import { formatShelfAndRow, formatSlot } from '../../utils/shelfUtils';
import { LayoutConfig, ShelfItem } from '../../types';
import { ReshelveItem } from './reshelveStorage';
import { SlotPickerSheet } from './SlotPickerSheet';
import { Slot } from '../../types';

interface GuidedReshelveModalProps {
  visible: boolean;
  onRequestClose: () => void;
  layout: LayoutConfig | null;
  selectedShelfId: string | null;
  onSelectShelf: (shelf: ShelfItem) => void;
  safeTopPadding: number;
  safeBottomPadding: number;
  guidedReshelveOpen: boolean;
  hasDismissedGuideOnce: boolean;
  pendingReshelve: ReshelveItem[];
  activeGuideItem: ReshelveItem | null;
  /** Top-left '<' button: closes the guide and the map. */
  onBack: () => void;
  /** Bottom banner 'OK': opens the step-by-step guide card. */
  onStartGuide: () => void;
  /** Card close button: closes the card and remembers it was dismissed. */
  onDismissGuide: () => void;
  onMarkReshelved: (id: string) => void | boolean | Promise<boolean | void>;
  /** Confirms a different spot than the suggested one (override). */
  onMarkReshelvedAt?: (id: string, slot: Slot) => Promise<boolean | void> | boolean | void;
  /** One-line status such as 'That spot just filled up'. */
  statusMessage?: string | null;
  /** Called after the last pending book is marked reshelved. */
  onGuideComplete: () => void;
}

export const GuidedReshelveModal: React.FC<GuidedReshelveModalProps> = ({
  visible,
  onRequestClose,
  layout,
  selectedShelfId,
  onSelectShelf,
  safeTopPadding,
  safeBottomPadding,
  guidedReshelveOpen,
  hasDismissedGuideOnce,
  pendingReshelve,
  activeGuideItem,
  onBack,
  onStartGuide,
  onDismissGuide,
  onMarkReshelved,
  onMarkReshelvedAt,
  statusMessage,
  onGuideComplete
}) => {
  const [picking, setPicking] = useState(false);
  const busy = useRef(false);
  const run = async (action: () => Promise<boolean | void> | boolean | void) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const ok = await action();
      if (ok !== false && pendingReshelve.length <= 1) onGuideComplete();
    } finally {
      busy.current = false;
    }
  };
  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={false}
      onRequestClose={onRequestClose}
    >
      <View className="flex-1 bg-slate-200 relative">
        <Map3DView
          layout={layout}
          selectedShelfId={selectedShelfId}
          onSelectShelf={onSelectShelf}
          hideLibrarian={true}
          arrowShelfId={guidedReshelveOpen && activeGuideItem ? activeGuideItem.shelfId : null}
        />

        {/* Top-Left '<' Back Button */}
        <View
          style={{ top: safeTopPadding }}
          className="absolute left-4 z-50"
        >
          <Pressable
            onPress={onBack}
            hitSlop={10}
            className="w-9 h-9 rounded-full bg-white/90 items-center justify-center shadow-md"
          >
            <ChevronLeftIcon color="#0f172a" />
          </Pressable>
        </View>

        {/* Bottom Reshelve Prompt Banner (when books wait & guided card is closed) */}
        {pendingReshelve.length > 0 && !guidedReshelveOpen && (
          <View
            style={{ bottom: safeBottomPadding + 8 }}
            className="absolute left-5 right-5 bg-white rounded-xl p-4 shadow-2xl flex-row items-center justify-between"
          >
            <View className="flex-1 pr-3">
              <Text className="text-base font-black text-slate-900">
                {hasDismissedGuideOnce
                  ? `${pendingReshelve.length} More book${pendingReshelve.length === 1 ? '' : 's'} to reshelve`
                  : 'Reshelve books'}
              </Text>
              <Text className="text-xs text-slate-500 mt-0.5">
                Tap OK for step-by-step shelf guidance
              </Text>
            </View>

            <Pressable
              onPress={onStartGuide}
              className="px-5 py-2.5 bg-sky-600 rounded-lg"
            >
              <Text className="text-xs font-black text-white uppercase tracking-wider">
                OK
              </Text>
            </Pressable>
          </View>
        )}

        {/* Bottom-Half Guided Reshelve Card */}
        {guidedReshelveOpen && activeGuideItem && (
          <View
            style={{ paddingBottom: safeBottomPadding }}
            className="absolute left-0 right-0 bottom-0 h-[50%] bg-white rounded-t-xl p-6 justify-between shadow-2xl"
          >
            {/* Top-Left Close Button */}
            <View className="flex-row items-center justify-between">
              <Pressable
                onPress={onDismissGuide}
                hitSlop={10}
                className="w-9 h-9 rounded-full bg-slate-200 items-center justify-center"
              >
                <CloseXIcon color="#0f172a" />
              </Pressable>
              <Text className="text-xs font-bold text-slate-400">
                {pendingReshelve.length} remaining
              </Text>
            </View>

            {/* Center High-Visibility Placement Instructions */}
            <View className="flex-1 justify-center items-center px-3">
              <Text
                className="text-2xl font-black text-slate-900 text-center leading-8"
                numberOfLines={3}
              >
                {activeGuideItem.bookTitle}
              </Text>
              <Text className="text-sm font-semibold text-slate-400 my-2">
                goes to
              </Text>
              <Text className="text-2xl font-black text-sky-700 text-center">
                {activeGuideItem.bay != null
                  ? formatSlot({ shelfId: activeGuideItem.shelfId, bay: activeGuideItem.bay, row: activeGuideItem.row }, layout)
                  : formatShelfAndRow(activeGuideItem.shelfId, activeGuideItem.row, layout)}
              </Text>
              {activeGuideItem.suggestion ? (
                <Text className="text-xs text-slate-400 mt-1 text-center">
                  {activeGuideItem.suggestion.best.reason}
                </Text>
              ) : null}
              {statusMessage ? (
                <Text className="text-xs text-amber-600 mt-1 text-center">{statusMessage}</Text>
              ) : null}
            </View>

            {/* Bottom-Right Next Button */}
            <View className={activeGuideItem.suggestion && onMarkReshelvedAt ? "flex-row justify-end items-center" : "flex-row justify-end"}>
              {activeGuideItem.suggestion && onMarkReshelvedAt ? (
                <Pressable onPress={() => setPicking(true)} hitSlop={8} className="px-3 py-2 mr-2">
                  <Text className="text-sm font-bold text-slate-500">Choose another</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => run(() => onMarkReshelved(activeGuideItem.id))}
                className="px-7 py-3.5 bg-sky-600 rounded-full shadow-sm active:bg-sky-700"
              >
                <Text className="text-sm font-black text-white">
                  {activeGuideItem.suggestion
                    ? 'Confirm'
                    : pendingReshelve.length <= 1 ? 'Done' : 'Next'}
                </Text>
              </Pressable>
            </View>
            {activeGuideItem.suggestion && onMarkReshelvedAt ? (
              <SlotPickerSheet
                visible={picking}
                layout={layout}
                alternatives={activeGuideItem.suggestion.alternatives}
                current={activeGuideItem.suggestion.best.slot}
                shelfIds={(layout?.items ?? []).filter((i) => i.type === 'shelf' && i.shelfId).map((i) => i.shelfId as string)}
                maxBay={17}
                maxRow={7}
                onClose={() => setPicking(false)}
                onPick={(slot) => {
                  setPicking(false);
                  void run(() => onMarkReshelvedAt(activeGuideItem.id, slot));
                }}
              />
            ) : null}
          </View>
        )}
      </View>
    </Modal>
  );
};
