import React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Map3DView } from '../../components/Map3DView';
import { ChevronLeftIcon, CloseXIcon } from '../../components/icons/AdminIcons';
import { formatShelfAndRow } from '../../utils/shelfUtils';
import { LayoutConfig, ShelfItem } from '../../types';
import { ReshelveItem } from './reshelveStorage';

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
  onMarkReshelved: (id: string) => void;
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
  onGuideComplete
}) => {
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
                {formatShelfAndRow(activeGuideItem.shelfId, activeGuideItem.row, layout)}
              </Text>
            </View>

            {/* Bottom-Right Next Button */}
            <View className="flex-row justify-end">
              <Pressable
                onPress={() => {
            onMarkReshelved(activeGuideItem.id);
            if (pendingReshelve.length <= 1) onGuideComplete();
          }}
                className="px-7 py-3.5 bg-sky-600 rounded-full shadow-sm active:bg-sky-700"
              >
                <Text className="text-sm font-black text-white">
                  {pendingReshelve.length <= 1 ? 'Done' : 'Next'}
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
};
