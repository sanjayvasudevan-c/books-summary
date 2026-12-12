import React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { CloseXIcon } from '../icons/AdminIcons';

interface TermsModalProps {
  visible: boolean;
  onClose: () => void;
}

export const TermsModal: React.FC<TermsModalProps> = ({ visible, onClose }) => {
  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      onRequestClose={() => onClose()}
    >
      <Pressable
        onPress={() => onClose()}
        className="flex-1 bg-slate-900/50 items-center justify-center px-5"
      >
        <Pressable onPress={(e) => e.stopPropagation()} className="w-full max-w-md">
          <View className="mb-3 items-start">
            <Pressable
              onPress={() => onClose()}
              className="w-9 h-9 rounded-full bg-slate-400/40 items-center justify-center"
            >
              <CloseXIcon color="#ffffff" />
            </Pressable>
          </View>
          <View className="bg-white rounded-xl p-5 shadow-2xl">
            <Text className="text-lg font-black text-slate-900 mb-3">
              Staff Circulation Policy
            </Text>
            <Text className="text-xs text-slate-600 leading-5 mb-2">
              1. Verify physical copy ID and condition before approving student borrow or return requests.
            </Text>
            <Text className="text-xs text-slate-600 leading-5 mb-2">
              2. Confirm reshelving checkpoints once returned copies are placed back on their assigned shelf and row.
            </Text>
            <Text className="text-xs text-slate-600 leading-5">
              3. Keep QR sticker labels clear and legible for student self-checkout scanning.
            </Text>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};
