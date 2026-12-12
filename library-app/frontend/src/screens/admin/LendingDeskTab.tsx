import React from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Map3DView } from '../../components/Map3DView';
import { Cube3DIcon } from '../../components/icons/AdminIcons';
import { formatShelfAndRow } from '../../utils/shelfUtils';
import { ActiveRequest, Book, LayoutConfig } from '../../types';

interface LendingDeskTabProps {
  safeTopPadding: number;
  layout: LayoutConfig | null;
  books: Book[];
  /** Optional: catalog totals when `books` is only the working set. */
  totalBooks?: number;
  borrowedCount?: number;
  pendingBorrows: ActiveRequest[];
  pendingReturns: ActiveRequest[];
  busyRequestId: string | null;
  actionError: string | null;
  /** Shelf the 3D preview arrow points at (current reshelve step), if any. */
  activeGuideShelfId: string | null;
  onOpenMap: () => void;
  onDismissError: () => void;
  onApprove: (requestId: string) => void;
  onDeclineBorrow: (requestId: string) => void;
  onConfirmReturn: (req: ActiveRequest) => void;
  onRejectReturn: (requestId: string) => void;
}

export const LendingDeskTab: React.FC<LendingDeskTabProps> = ({
  safeTopPadding,
  layout,
  books,
  totalBooks,
  borrowedCount,
  pendingBorrows,
  pendingReturns,
  busyRequestId,
  actionError,
  activeGuideShelfId,
  onOpenMap,
  onDismissError,
  onApprove,
  onDeclineBorrow,
  onConfirmReturn,
  onRejectReturn
}) => {
  const totalPending = pendingBorrows.length + pendingReturns.length;
  const activeBorrowedCount =
    borrowedCount ?? books.filter((b) => b.status === 'borrowed' || b.status === 'return_pending').length;

  return (
    <ScrollView
      className="flex-1 bg-appBg"
      contentContainerStyle={{
        paddingTop: safeTopPadding + 8,
        paddingHorizontal: 20,
        paddingBottom: 130
      }}
      showsVerticalScrollIndicator={false}
    >
      {/* Small Non-Intrusive 3D Library Preview at Top Center with '3D' Badge in Bottom-Left */}
      <Pressable
        onPress={onOpenMap}
        style={({ pressed }) => [{ opacity: pressed ? 0.92 : 1 }]}
        className="w-full h-44 rounded-xl overflow-hidden bg-slate-200 relative mb-6 shadow-xs"
      >
        <View pointerEvents="none" className="flex-1">
          <Map3DView
            layout={layout}
            selectedShelfId={null}
            onSelectShelf={() => {}}
            hideLibrarian={true}
            arrowShelfId={activeGuideShelfId}
          />
        </View>

        {/* Bottom-Left 3D Icon & Label */}
        <View className="absolute bottom-3 left-3 bg-slate-900/85 px-3 py-1.5 rounded-lg flex-row items-center">
          <Cube3DIcon color="#ffffff" />
          <Text className="text-xs font-black text-white ml-1.5">3D</Text>
        </View>
      </Pressable>

      {/* Library Stats Moved From Profile (Issued | Pending | Books) */}
      <View className="py-2 flex-row items-center mb-5">
        <View className="flex-1 flex-row items-baseline justify-center">
          <Text
            style={[
              { fontSize: 26 },
              Platform.select({
                android: { fontFamily: 'sans-serif-black', fontWeight: '900' as const },
                default: { fontWeight: '900' as const }
              })
            ]}
            className="text-slate-900"
          >
            {activeBorrowedCount}
          </Text>
          <Text className="text-xs font-semibold text-slate-500 ml-1.5">Issued</Text>
        </View>

        <View className="w-[1px] h-6 bg-slate-300/60" />

        <View className="flex-1 flex-row items-baseline justify-center">
          <Text
            style={[
              { fontSize: 26 },
              Platform.select({
                android: { fontFamily: 'sans-serif-black', fontWeight: '900' as const },
                default: { fontWeight: '900' as const }
              })
            ]}
            className="text-slate-900"
          >
            {totalPending}
          </Text>
          <Text className="text-xs font-semibold text-slate-500 ml-1.5">Pending</Text>
        </View>

        <View className="w-[1px] h-6 bg-slate-300/60" />

        <View className="flex-1 flex-row items-baseline justify-center">
          <Text
            style={[
              { fontSize: 26 },
              Platform.select({
                android: { fontFamily: 'sans-serif-black', fontWeight: '900' as const },
                default: { fontWeight: '900' as const }
              })
            ]}
            className="text-slate-900"
          >
            {totalBooks ?? books.length}
          </Text>
          <Text className="text-xs font-semibold text-slate-500 ml-1.5">Books</Text>
        </View>
      </View>

      {actionError && (
        <View className="bg-rose-50 rounded-xl p-3 mb-4 flex-row items-center justify-between">
          <Text className="text-xs font-semibold text-rose-700 flex-1 mr-2">
            {actionError}
          </Text>
          <Pressable onPress={onDismissError}>
            <Text className="text-xs font-bold text-rose-900">Dismiss</Text>
          </Pressable>
        </View>
      )}

      {/* Blue Box: Borrow Notifications */}
      <View className="bg-sky-50 rounded-xl p-4 mb-4">
        <View className="flex-row items-center justify-between mb-3">
          <Text className="text-xs font-black text-sky-900 uppercase tracking-wider">
            Borrow Requests ({pendingBorrows.length})
          </Text>
        </View>

        {pendingBorrows.length === 0 ? (
          <Text className="text-xs text-sky-700/70 py-2">
            No pending borrow requests right now.
          </Text>
        ) : (
          pendingBorrows.map((item) => {
            const isBusy = busyRequestId === item.id;
            const matchedBook = books.find((b) => b.id === item.bookId);
            const readableLoc = formatShelfAndRow(
              matchedBook?.shelfId || item.shelfId,
              matchedBook?.row,
              layout
            );
            return (
              <View key={item.id} className="bg-white rounded-lg p-3.5 mb-2.5">
                <Text className="text-sm font-bold text-slate-900">{item.bookTitle}</Text>
                <Text className="text-xs text-slate-500 mt-0.5">
                  {item.studentName} • {readableLoc}
                </Text>
                <View className="flex-row items-center mt-3">
                  <Pressable
                    onPress={() => onApprove(item.id)}
                    disabled={isBusy}
                    className="flex-1 py-2 rounded-lg bg-sky-600 items-center mr-2"
                  >
                    <Text className="text-xs font-bold text-white">
                      {isBusy ? 'Approving...' : 'Approve'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => onDeclineBorrow(item.id)}
                    disabled={isBusy}
                    className="px-4 py-2 rounded-lg bg-slate-100 items-center"
                  >
                    <Text className="text-xs font-bold text-slate-600">Decline</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Green Box: Return / Withdrawal Notifications */}
      <View className="bg-emerald-50 rounded-xl p-4">
        <View className="flex-row items-center justify-between mb-3">
          <Text className="text-xs font-black text-emerald-900 uppercase tracking-wider">
            Return Verifications ({pendingReturns.length})
          </Text>
        </View>

        {pendingReturns.length === 0 ? (
          <Text className="text-xs text-emerald-700/70 py-2">
            No pending return verifications right now.
          </Text>
        ) : (
          pendingReturns.map((item) => {
            const isBusy = busyRequestId === item.id;
            const matchedBook = books.find((b) => b.id === item.bookId);
            const readableLoc = formatShelfAndRow(
              matchedBook?.shelfId || item.shelfId,
              matchedBook?.row,
              layout
            );
            return (
              <View key={item.id} className="bg-white rounded-lg p-3.5 mb-2.5">
                <Text className="text-sm font-bold text-slate-900">{item.bookTitle}</Text>
                <Text className="text-xs text-slate-500 mt-0.5">
                  {item.studentName} • Goes to {readableLoc}
                </Text>
                <View className="flex-row items-center mt-3">
                  <Pressable
                    onPress={() => onConfirmReturn(item)}
                    disabled={isBusy}
                    className="flex-1 py-2 rounded-lg bg-emerald-600 items-center mr-2"
                  >
                    <Text className="text-xs font-bold text-white">
                      {isBusy ? 'Confirming...' : 'Confirm Return'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => onRejectReturn(item.id)}
                    disabled={isBusy}
                    className="px-4 py-2 rounded-lg bg-slate-100 items-center"
                  >
                    <Text className="text-xs font-bold text-slate-600">Reject</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
};
