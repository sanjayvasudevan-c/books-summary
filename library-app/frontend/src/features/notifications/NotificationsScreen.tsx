import React from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { AppNotification } from '../../services/notificationRepository';

export function timeAgo(iso: string, now: Date = new Date()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const mins = Math.floor((now.getTime() - t) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  return `${Math.floor(hrs / 24)} d ago`;
}

export interface NotificationsScreenProps {
  items: AppNotification[];
  loading: boolean;
  error: boolean;
  onRead: (id: string) => void;
  onRefresh: () => void;
  onClose: () => void;
}

export const NotificationsScreen: React.FC<NotificationsScreenProps> = ({ items, loading, error, onRead, onRefresh, onClose }) => (
  <View className="flex-1 bg-white">
    <View className="flex-row items-center px-4 py-3 border-b border-slate-200">
      <Pressable testID="notifications-close" onPress={onClose} className="pr-4 py-1">
        <Text className="text-sm font-bold text-sky-700">Back</Text>
      </Pressable>
      <Text className="text-base font-bold text-slate-900">Notifications</Text>
    </View>
    {error ? <Text className="px-4 py-3 text-red-600">Could not load notifications.</Text> : null}
    <FlatList
      data={items}
      keyExtractor={(n) => n.id}
      refreshing={loading}
      onRefresh={onRefresh}
      ListEmptyComponent={!loading && !error ? <Text className="px-4 py-6 text-slate-500">You are all caught up.</Text> : undefined}
      renderItem={({ item }) => (
        <Pressable
          testID={`notice-${item.id}`}
          onPress={() => !item.readAt && onRead(item.id)}
          className={`px-4 py-3 border-b border-slate-100 ${item.readAt ? '' : 'bg-sky-50'}`}
        >
          <View className="flex-row items-center">
            {!item.readAt ? <View testID="unread-dot" className="w-2 h-2 rounded-full bg-sky-600 mr-2" /> : null}
            <Text className="text-sm font-bold text-slate-900 flex-1">{item.title}</Text>
            <Text className="text-xs text-slate-400">{timeAgo(item.createdAt)}</Text>
          </View>
          <Text className="text-sm text-slate-600 mt-1">{item.body}</Text>
        </Pressable>
      )}
    />
  </View>
);
