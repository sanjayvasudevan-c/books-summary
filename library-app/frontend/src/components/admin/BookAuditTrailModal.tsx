import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { HistoryIcon } from '../icons/AdminIcons';
import { formatShelfAndRow } from '../../utils/shelfUtils';
import { Book, LayoutConfig } from '../../types';

interface BookAuditTrailModalProps {
  visible: boolean;
  /** The live copy to display (the caller resolves it from the catalog; this modal never fetches). */
  book: Book | null;
  layout: LayoutConfig | null;
  onClose: () => void;
  onMoveRow: (book: Book, row: number) => void;
}

export const BookAuditTrailModal: React.FC<BookAuditTrailModalProps> = ({
  visible,
  book: liveAuditBook,
  layout,
  onClose,
  onMoveRow
}) => {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={() => onClose()}
    >
      <View className="flex-1 justify-end bg-black/50">
        <View className="bg-white rounded-t-xl p-6 pb-10 max-h-[85%] shadow-2xl">
          <View className="flex-row justify-between items-center pb-3 border-b border-slate-200">
            <View className="flex-row items-center flex-1 mr-3">
              <View className="w-8 h-8 rounded-lg bg-sky-50 items-center justify-center mr-2">
                <HistoryIcon color="#0284c7" />
              </View>
              <View className="flex-1">
                <Text className="text-base font-bold text-slate-900" numberOfLines={1}>
                  {liveAuditBook?.title}
                </Text>
                <Text className="text-xs font-mono text-slate-500 font-bold">
                  {liveAuditBook?.id}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={() => onClose()}
              className="px-3 py-1.5 rounded-lg bg-slate-100"
            >
              <Text className="text-xs font-bold text-slate-600">Close</Text>
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} className="mt-4">
            <Text className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
              Current Custody & Status
            </Text>
            <View className="bg-slate-50 rounded-xl p-4 mb-4">
              {liveAuditBook?.status === 'borrowed' ? (
                <View>
                  <View className="flex-row items-center mb-1">
                    <View className="w-2.5 h-2.5 rounded-full bg-rose-500 mr-2" />
                    <Text className="text-xs font-bold text-rose-800">
                      Currently Held by Student
                    </Text>
                  </View>
                  <Text className="text-sm font-bold text-slate-900 mt-1">
                    {liveAuditBook.currentOwner?.studentName}
                  </Text>
                  <Text className="text-xs text-slate-500 font-mono mt-0.5">
                    Student ID: {liveAuditBook.currentOwner?.studentId} • Pass:{' '}
                    {liveAuditBook.currentOwner?.loanId}
                  </Text>
                  <Text className="text-xs text-rose-600 font-bold mt-1">
                    Issued: {liveAuditBook.currentOwner?.borrowedDate} • Due:{' '}
                    {liveAuditBook.currentOwner?.dueDate}
                  </Text>
                </View>
              ) : liveAuditBook?.status === 'return_pending' ? (
                <View>
                  <View className="flex-row items-center">
                    <View className="w-2.5 h-2.5 rounded-full bg-amber-500 mr-2" />
                    <Text className="text-xs font-bold text-amber-800">
                      Return Pending Desk Verification
                    </Text>
                  </View>
                  <Text className="text-xs text-slate-600 mt-1">
                    Student has initiated return. Awaiting physical inspection at circulation desk.
                  </Text>
                </View>
              ) : (
                <View className="flex-row items-center">
                  <View className="w-2.5 h-2.5 rounded-full bg-emerald-500 mr-2" />
                  <Text className="text-xs font-bold text-emerald-800">
                    Available ({formatShelfAndRow(liveAuditBook?.shelfId, liveAuditBook?.row, layout)})
                  </Text>
                </View>
              )}
            </View>

            {/* Quick Row Rebalance (1-7) */}
            {liveAuditBook && (
              <View className="mb-4">
                <Text className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                  Shelf Row Placement
                </Text>
                <View className="flex-row items-center justify-between">
                  {[1, 2, 3, 4, 5, 6, 7].map((rNum) => {
                    const isCurrent = liveAuditBook.row === rNum;
                    return (
                      <Pressable
                        key={rNum}
                        onPress={() => onMoveRow(liveAuditBook, rNum)}
                        className={`w-9 h-9 rounded-lg items-center justify-center ${
                          isCurrent ? 'bg-sky-600' : 'bg-slate-100'
                        }`}
                      >
                        <Text
                          className={`text-xs font-bold ${
                            isCurrent ? 'text-white' : 'text-slate-700'
                          }`}
                        >
                          {rNum}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            <Text className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
              Lifetime Borrower Audit Trail
            </Text>

            {!liveAuditBook?.history || liveAuditBook.history.length === 0 ? (
              <View className="p-6 items-center bg-slate-50 rounded-xl">
                <Text className="text-xs text-slate-500 font-medium">
                  No past borrowing history recorded for this copy.
                </Text>
              </View>
            ) : (
              liveAuditBook.history.map((hist, hIdx) => (
                <View
                  key={`${hist.loanId}-${hIdx}`}
                  className="bg-slate-50 rounded-xl p-3.5 mb-2.5"
                >
                  <View className="flex-row items-center justify-between pb-1.5 border-b border-slate-200">
                    <Text className="text-xs font-mono font-bold text-sky-800">
                      {hist.loanId}
                    </Text>
                    <Text className="text-[10px] text-slate-400">
                      {hist.returnedDate ? `Returned: ${hist.returnedDate}` : 'In Progress'}
                    </Text>
                  </View>
                  <Text className="text-xs font-bold text-slate-900 mt-1">
                    {hist.studentName} ({hist.studentId})
                  </Text>
                  <Text className="text-[11px] text-slate-500 mt-0.5">
                    Issued: {hist.borrowedDate} • Due: {hist.dueDate}
                  </Text>
                  {hist.returnApprovedBy && (
                    <Text className="text-[10px] text-emerald-700 font-semibold mt-1">
                      Verified by: {hist.returnApprovedBy}
                    </Text>
                  )}
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};
