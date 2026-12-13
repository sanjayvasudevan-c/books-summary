import React from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

export const Sample: React.FC = () => <Text className="text-xs text-amber-700">sample</Text>;
export const Empty: React.FC<{ text: string }> = ({ text }) => <Text testID="empty" className="text-sm text-slate-500 p-4">{text}</Text>;
export const Heading: React.FC<{ text: string }> = ({ text }) => <Text className="text-sm font-bold text-slate-700 mt-4 mb-2">{text}</Text>;

export const Card: React.FC<{ testID?: string; title: string; sub?: string; sample?: boolean; onPress?: () => void }> = ({ testID, title, sub, sample, onPress }) => (
  <Pressable testID={testID} onPress={onPress} className="p-3 rounded-xl border border-slate-200 mb-2">
    <View className="flex-row justify-between">
      <Text className="text-sm font-bold text-slate-900 flex-1" numberOfLines={2}>{title}</Text>
      {sample ? <Sample /> : null}
    </View>
    {sub ? <Text className="text-xs text-slate-500 mt-1" numberOfLines={3}>{sub}</Text> : null}
  </Pressable>
);

const SAFE_URL = /^https?:\/\//i;

/** External web link (https or http only); anything else (javascript:, data:, intent:) renders as plain text and never opens. */
export const ExtLink: React.FC<{ testID?: string; label: string; url: string }> = ({ testID, label, url }) =>
  typeof url === 'string' && SAFE_URL.test(url.trim()) ? (
    <Pressable testID={testID} onPress={() => Linking.openURL(url.trim())} className="py-2">
      <Text className="text-sm text-sky-700 underline">{label}</Text>
    </Pressable>
  ) : (
    <Text testID={testID} className="text-sm text-slate-700 py-2">{label}</Text>
  );
