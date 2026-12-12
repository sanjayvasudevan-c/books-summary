import React, { useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { CheckMarkIcon, Cube3DIcon } from '../../components/icons/AdminIcons';
import { formatShelfAndRow } from '../../utils/shelfUtils';
import { formatDisplayDate } from '../../utils/dateUtils';
import { Book, LayoutConfig } from '../../types';
import { ReshelveItem, getTodayIso, toIsoDay } from './reshelveStorage';

interface ReshelveTabProps {
  safeTopPadding: number;
  layout: LayoutConfig | null;
  books: Book[];
  reshelveQueue: ReshelveItem[];
  pendingReshelve: ReshelveItem[];
  showOlderHistory: boolean;
  onToggleOlderHistory: () => void;
  onOpenGuide: () => void;
  onMarkReshelved: (id: string) => void;
}

export const ReshelveTab: React.FC<ReshelveTabProps> = ({
  safeTopPadding,
  layout,
  books,
  reshelveQueue,
  pendingReshelve,
  showOlderHistory,
  onToggleOlderHistory,
  onOpenGuide,
  onMarkReshelved
}) => {
  const todayIso = getTodayIso();

  const todayReturnsList = useMemo(
    () => reshelveQueue.filter((item) => item.returnedDate === todayIso),
    [reshelveQueue, todayIso]
  );

  // Google Photos-style grouped return history across reshelveQueue + book.history
  const groupedHistoryDays = useMemo(() => {
    const dayMap = new Map<
      string,
      { id: string; bookTitle: string; bookId: string; shelfId: string; row: number; reshelved: boolean }[]
    >();

    for (const item of reshelveQueue) {
      const dayKey = item.returnedDate || todayIso;
      if (!dayMap.has(dayKey)) dayMap.set(dayKey, []);
      dayMap.get(dayKey)!.push(item);
    }

    for (const b of books) {
      for (const h of b.history || []) {
        if (h.returnedDate) {
          const dayKey = toIsoDay(h.returnedDate);
          if (!dayMap.has(dayKey)) dayMap.set(dayKey, []);
          const arr = dayMap.get(dayKey)!;
          if (!arr.some((x) => x.bookId === b.id)) {
            arr.push({
              id: `${b.id}-${h.loanId}`,
              bookTitle: b.title,
              bookId: b.id,
              shelfId: b.shelfId,
              row: b.row,
              reshelved: true
            });
          }
        }
      }
    }

    return Array.from(dayMap.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([dayIso, items]) => ({
        dayIso,
        label: dayIso === todayIso ? `Today • ${formatDisplayDate(dayIso)}` : formatDisplayDate(dayIso),
        items
      }));
  }, [reshelveQueue, books, todayIso]);

  return (
    <View className="flex-1 bg-appBg">
                <View
                  style={{ paddingTop: safeTopPadding + 8 }}
                  className="px-5 pb-3 flex-row items-center justify-between"
                >
                  <Text className="text-xl font-black text-slate-900 tracking-tight">
                    Reshelve
                  </Text>
                  <Pressable
                    onPress={() => onToggleOlderHistory()}
                    style={({ pressed }) => [{ opacity: pressed ? 0.75 : 1 }]}
                    className="px-3.5 py-1.5 rounded-full bg-white"
                  >
                    <Text className="text-xs font-bold text-sky-700">
                      {showOlderHistory ? 'Today Only' : 'View Older History'}
                    </Text>
                  </Pressable>
                </View>

                <ScrollView
                  contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 130 }}
                  showsVerticalScrollIndicator={false}
                >
                  {!showOlderHistory ? (
                    <>
                      {pendingReshelve.length > 0 && (
                        <Pressable
                          onPress={onOpenGuide}
                          className="bg-sky-600 rounded-xl p-4 mb-4 flex-row items-center justify-between"
                        >
                          <View className="flex-1 pr-3">
                            <Text className="text-sm font-black text-white">
                              Open 3D Reshelve Guide ({pendingReshelve.length})
                            </Text>
                            <Text className="text-xs text-sky-100 mt-0.5">
                              Point bright 3D arrow to each shelf step-by-step
                            </Text>
                          </View>
                          <Cube3DIcon color="#ffffff" />
                        </Pressable>
                      )}

                      {todayReturnsList.length === 0 ? (
                        <View className="py-20 items-center">
                          <Text className="text-sm font-bold text-slate-600">
                            No books returned today
                          </Text>
                          <Text className="text-xs text-slate-400 mt-1 text-center">
                            Tap "View Older History" above to browse past returned books.
                          </Text>
                        </View>
                      ) : (
                        todayReturnsList.map((item) => {
                          const readableLoc = formatShelfAndRow(item.shelfId, item.row, layout);
                          return (
                            <View
                              key={item.id}
                              className="bg-white rounded-xl p-4 mb-2.5 flex-row items-center justify-between shadow-xs"
                            >
                              <View className="flex-1 pr-3">
                                <Text className="text-sm font-bold text-slate-900 leading-5">
                                  {item.reshelved
                                    ? `Reshelved ${item.bookTitle}`
                                    : `Reshelve ${item.bookTitle} to ${readableLoc}`}
                                </Text>
                                <Text className="text-[11px] text-slate-500 mt-0.5">
                                  {readableLoc} • {item.bookId}
                                </Text>
                              </View>

                              {!item.reshelved ? (
                                <Pressable
                                  onPress={() => onMarkReshelved(item.id)}
                                  hitSlop={10}
                                  className="w-10 h-10 rounded-full bg-emerald-50 items-center justify-center"
                                >
                                  <CheckMarkIcon color="#16a34a" />
                                </Pressable>
                              ) : (
                                <View className="w-8 h-8 rounded-full bg-slate-100 items-center justify-center">
                                  <CheckMarkIcon color="#16a34a" />
                                </View>
                              )}
                            </View>
                          );
                        })
                      )}
                    </>
                  ) : groupedHistoryDays.length === 0 ? (
                    <View className="py-20 items-center">
                      <Text className="text-sm font-bold text-slate-600">No return history yet</Text>
                    </View>
                  ) : (
                    groupedHistoryDays.map((group) => (
                      <View key={group.dayIso} className="mb-5">
                        {/* Google Photos-Style Day ---- Header */}
                        <View className="flex-row items-center mb-2.5 px-1">
                          <Text className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-3">
                            {group.label}
                          </Text>
                          <View className="flex-1 h-[1px] bg-slate-300/70 mr-1" />
                        </View>

                        {group.items.map((item) => {
                          const readableLoc = formatShelfAndRow(item.shelfId, item.row, layout);
                          return (
                            <View
                              key={item.id}
                              className="bg-white rounded-xl p-3.5 mb-2 flex-row items-center justify-between"
                            >
                              <View className="flex-1 pr-2">
                                <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>
                                  {item.bookTitle}
                                </Text>
                                <Text className="text-xs text-slate-500 mt-0.5">
                                  {readableLoc} • {item.bookId}
                                </Text>
                              </View>
                              <View className="w-7 h-7 rounded-full bg-emerald-50 items-center justify-center">
                                <CheckMarkIcon color="#16a34a" />
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    ))
                  )}
                </ScrollView>
              </View>
  );
};
