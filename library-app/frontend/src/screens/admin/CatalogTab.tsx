import React from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { formatShelfAndRow, getReadableShelfName } from '../../utils/shelfUtils';
import { Book, LayoutConfig } from '../../types';

interface CatalogTabProps {
  safeTopPadding: number;
  books: Book[];
  layout: LayoutConfig | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onAddBook: () => void;
  onAudit: (book: Book) => void;
  onShowQR: (book: Book) => void;
  onDelete: (id: string) => void;
  /** Paged mode: `books` is already the search result; the pack total feeds the placeholder. */
  prefiltered?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  totalCount?: number;
}

export const CatalogTab: React.FC<CatalogTabProps> = ({
  safeTopPadding,
  books,
  layout,
  searchQuery,
  onSearchChange,
  onAddBook,
  onAudit,
  onShowQR,
  onDelete,
  prefiltered,
  hasMore,
  onLoadMore,
  totalCount
}) => {
  const filteredBooks = prefiltered ? books : books.filter((b) => {
    const q = searchQuery.toLowerCase();
    const readableShelf = getReadableShelfName(b.shelfId, layout).toLowerCase();
    return (
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      b.category.toLowerCase().includes(q) ||
      readableShelf.includes(q) ||
      b.id.toLowerCase().includes(q)
    );
  });

  return (
    <View className="flex-1 bg-appBg">
      <View
        style={{ paddingTop: safeTopPadding + 8 }}
        className="px-5 pb-3 flex-row items-center justify-between"
      >
        <Text className="text-xl font-black text-slate-900 tracking-tight">
          Catalog
        </Text>
        <Pressable
          onPress={onAddBook}
          style={({ pressed }) => [{ opacity: pressed ? 0.8 : 1 }]}
          className="px-4 py-2 bg-slate-900 rounded-full items-center justify-center"
        >
          <Text className="text-xs font-bold text-white">+ Add Book</Text>
        </Pressable>
      </View>

      <View className="px-5 pb-3">
        <TextInput
          placeholder={`Search from ${totalCount ?? books.length} books`}
          placeholderTextColor="#64748b"
          value={searchQuery}
          onChangeText={onSearchChange}
          className="bg-white text-slate-900 px-4 py-3 rounded-full text-sm"
        />
      </View>

      <FlatList
        data={filteredBooks}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        {...(hasMore && onLoadMore ? { onEndReached: onLoadMore, onEndReachedThreshold: 0.5 } : {})}
        renderItem={({ item }) => {
          const isBorrowed = item.status === 'borrowed';
          const isPendingReturn = item.status === 'return_pending';
          const readableLocation = formatShelfAndRow(item.shelfId, item.row, layout);

          return (
            <View className="bg-white p-4 rounded-xl mb-3 shadow-xs">
              <View className="flex-row items-start justify-between">
                <View className="flex-1 mr-3">
                  <Text className="text-sm font-bold text-slate-900">{item.title}</Text>
                  <Text className="text-xs text-slate-500 mt-0.5">{item.author}</Text>
                  <View className="flex-row items-center mt-2 flex-wrap">
                    <Text className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-mono font-bold mr-2">
                      {item.id}
                    </Text>
                    <Text className="text-[11px] font-semibold text-slate-600">
                      {readableLocation}
                    </Text>
                  </View>

                  {isPendingReturn ? (
                    <View className="mt-2.5 p-2 rounded-lg bg-amber-50 flex-row items-center">
                      <View className="w-2 h-2 rounded-full bg-amber-500 mr-1.5" />
                      <Text className="text-[11px] font-bold text-amber-900">
                        Return Pending Verification at Desk
                      </Text>
                    </View>
                  ) : isBorrowed ? (
                    <View className="mt-2.5 p-2 rounded-lg bg-rose-50">
                      <View className="flex-row items-center">
                        <View className="w-2 h-2 rounded-full bg-rose-500 mr-1.5" />
                        <Text className="text-[11px] font-bold text-rose-800">
                          Borrowed by: {item.currentOwner?.studentName || 'Student'}
                        </Text>
                      </View>
                      <Text className="text-[10px] text-rose-700 mt-0.5 font-mono">
                        Due Date: {item.currentOwner?.dueDate || item.unavailableUntil || 'Return'}
                      </Text>
                    </View>
                  ) : (
                    <View className="flex-row items-center mt-2.5">
                      <View className="w-2 h-2 rounded-full bg-emerald-500 mr-1.5" />
                      <Text className="text-[11px] font-bold text-emerald-700">
                        Available on Shelf
                      </Text>
                    </View>
                  )}
                </View>

                <View className="flex-row items-center">
                  <Pressable
                    onPress={() => onAudit(item)}
                    className="px-2.5 py-1.5 bg-sky-50 rounded-lg mr-1.5"
                  >
                    <Text className="text-xs font-bold text-sky-700">Audit</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => onShowQR(item)}
                    className="px-2.5 py-1.5 bg-slate-100 rounded-lg mr-1.5"
                  >
                    <Text className="text-xs font-semibold text-slate-700">QR</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => onDelete(item.id)}
                    className="px-2.5 py-1.5 bg-rose-50 rounded-lg"
                  >
                    <Text className="text-xs font-semibold text-rose-700">Del</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
};
