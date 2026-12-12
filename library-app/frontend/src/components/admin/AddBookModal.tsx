import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { getReadableShelfName } from '../../utils/shelfUtils';
import { Category, LayoutConfig, ShelfItem, Slot } from '../../types';
import { Suggestion } from '../../services/shelf/types';

export interface AddBookModalProps {
  visible: boolean;
  categories: Category[];
  layout: LayoutConfig | null;
  /** Pre-fill (e.g. from a shelf row). Applied whenever a new object is passed. */
  initial: { category?: string; shelfId: string; row: string } | null;
  onClose: () => void;
  onSave: (input: {
    title: string;
    author: string;
    category: string;
    shelfId: string;
    row: number;
    bay?: number;
    placement?: { slot: Slot; suggestion?: Suggestion | null };
  }) => Promise<void>;
  /** Shelf-memory suggestion for the chosen category/shelf; absent = modal renders as before. */
  suggestion?: Suggestion | null;
  suggestionError?: string;
  onRequestSuggestion?: (category: string, shelfId: string) => void;
}

export const AddBookModal: React.FC<AddBookModalProps> = ({
  visible,
  categories,
  layout,
  initial,
  onClose,
  onSave,
  suggestion,
  onRequestSuggestion
}) => {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState('Computer Science');
  const [shelfId, setShelfId] = useState('SH-CS-1');
  const [row, setRow] = useState('1');

  // Shelf/row stop following the suggestion once the librarian edits them.
  const touched = useRef(false);

  useEffect(() => {
    if (visible && onRequestSuggestion) onRequestSuggestion(category, shelfId);
    // Only when the sheet opens; chip handlers request again themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => {
    if (!suggestion || touched.current) return;
    setShelfId(suggestion.best.slot.shelfId);
    setRow(String(suggestion.best.slot.row));
  }, [suggestion]);

  useEffect(() => {
    if (!initial) return;
    touched.current = true;
    if (initial.category) setCategory(initial.category);
    setShelfId(initial.shelfId);
    setRow(initial.row);
  }, [initial]);

  const availableShelvesForCategory =
    layout?.items.filter(
      (it): it is ShelfItem => it.type === 'shelf' && it.category === category
    ) || [];

  const handleSave = async () => {
    if (!title.trim() || !author.trim()) return;

    const rowNum = parseInt(row, 10) || 1;
    const best = suggestion?.best.slot;
    const useSuggested = !!best && best.shelfId === shelfId && best.row === rowNum;
    await onSave({
      title: title.trim(),
      author: author.trim(),
      category,
      shelfId,
      row: rowNum,
      ...(useSuggested && best ? { bay: best.bay, placement: { slot: best, suggestion } } : {})
    });

    setTitle('');
    setAuthor('');
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={true}>
      <View className="flex-1 justify-end bg-black/40">
        <View className="bg-white rounded-t-xl p-6 pb-10 max-h-[90%] shadow-2xl">
          <View className="flex-row justify-between items-center mb-4">
            <Text className="text-lg font-bold text-slate-900">Add New Book to Shelf</Text>
            <Pressable
              onPress={() => onClose()}
              className="px-3 py-1 rounded-lg bg-slate-100"
            >
              <Text className="text-slate-600 font-bold text-xs">Close</Text>
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <TextInput
              placeholder="Book Title"
              placeholderTextColor="#94a3b8"
              value={title}
              onChangeText={setTitle}
              className="bg-slate-100 text-slate-900 px-4 py-3 rounded-lg text-sm mb-3"
            />

            <TextInput
              placeholder="Author"
              placeholderTextColor="#94a3b8"
              value={author}
              onChangeText={setAuthor}
              className="bg-slate-100 text-slate-900 px-4 py-3 rounded-lg text-sm mb-3"
            />

            <Text className="text-xs font-bold text-slate-600 mb-1.5 uppercase tracking-wide">
              1. Select Category
            </Text>
            <View className="flex-row flex-wrap mb-3">
              {categories.map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => {
                    touched.current = false;
                    setCategory(c.name);
                    setShelfId(c.shelfId);
                    onRequestSuggestion?.(c.name, c.shelfId);
                  }}
                  className={`px-3 py-1.5 rounded-lg mr-2 mb-2 flex-row items-center ${
                    category === c.name ? 'bg-sky-100' : 'bg-slate-100'
                  }`}
                >
                  <View
                    className="w-2 h-2 rounded-full mr-2"
                    style={{ backgroundColor: c.color }}
                  />
                  <Text
                    className={`text-xs font-bold ${
                      category === c.name ? 'text-sky-800' : 'text-slate-700'
                    }`}
                  >
                    {c.name}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text className="text-xs font-bold text-slate-600 mb-1.5 uppercase tracking-wide">
              2. Select Shelf
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row mb-4">
              {availableShelvesForCategory.map((sh) => {
                const targetId = sh.shelfId || sh.id;
                const isSelected = shelfId === targetId;
                return (
                  <Pressable
                    key={sh.id}
                    onPress={() => {
                      touched.current = true;
                      setShelfId(targetId);
                      onRequestSuggestion?.(category, targetId);
                    }}
                    className={`px-3.5 py-2.5 rounded-lg mr-2 ${
                      isSelected ? 'bg-sky-100' : 'bg-slate-100'
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        isSelected ? 'text-sky-800' : 'text-slate-700'
                      }`}
                    >
                      {sh.title || sh.aisle || targetId}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View className="flex-row mb-6">
              <View className="flex-1 mr-2">
                <Text className="text-xs font-bold text-slate-600 mb-1 uppercase tracking-wide">
                  Assigned Shelf
                </Text>
                <View className="bg-slate-100 px-3 py-3 rounded-lg">
                  <Text className="text-xs text-sky-800 font-bold">
                    {getReadableShelfName(shelfId, layout)}
                  </Text>
                </View>
              </View>
              <View className="flex-1">
                <Text className="text-xs font-bold text-slate-600 mb-1 uppercase tracking-wide">
                  Row Number (1-7)
                </Text>
                <TextInput
                  value={row}
                  onChangeText={(v) => {
                    touched.current = true;
                    setRow(v);
                  }}
                  keyboardType="numeric"
                  className="bg-slate-100 text-slate-900 px-3 py-3 rounded-lg text-xs"
                />
              </View>
            </View>

            {suggestion && suggestion.best.slot.shelfId === shelfId && String(suggestion.best.slot.row) === row ? (
              <Text className="text-xs text-slate-400 -mt-4 mb-4">
                Bay {suggestion.best.slot.bay}: {suggestion.best.reason}
              </Text>
            ) : null}

            <Pressable
              onPress={handleSave}
              className="w-full py-3.5 bg-slate-900 rounded-lg items-center"
            >
              <Text className="text-sm font-bold text-white">Save Book & Assign QR</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};
