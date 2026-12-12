import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { CloseXIcon } from '../icons/AdminIcons';
import { ShelfSetupPanel } from '../../features/admin/shelf/ShelfSetupPanel';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Task 13 adds the Audit section here. */
  auditSection?: React.ReactNode;
}

/** Admin-only shelf tools: Setup (geometry, fill, rule suggestions) and Audit. */
export const ShelfToolsModal: React.FC<Props> = ({ visible, onClose, auditSection }) => (
  <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
    <View className="flex-1 justify-end bg-black/40">
      <View className="bg-white rounded-t-xl p-5 max-h-[90%]">
        <View className="flex-row items-center justify-between mb-3">
          <Text className="text-lg font-black text-slate-900">Shelf tools</Text>
          <Pressable onPress={onClose} hitSlop={10} className="w-9 h-9 rounded-full bg-slate-200 items-center justify-center">
            <CloseXIcon color="#0f172a" />
          </Pressable>
        </View>
        <ScrollView showsVerticalScrollIndicator={false}>
          <Text className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-2">Setup</Text>
          <ShelfSetupPanel />
          {auditSection ? (
            <>
              <Text className="text-xs font-bold text-slate-400 uppercase tracking-wide mt-6 mb-2">Audit</Text>
              {auditSection}
            </>
          ) : null}
        </ScrollView>
      </View>
    </View>
  </Modal>
);
