import React from 'react';
import { Pressable, Text } from 'react-native';
import { useStack } from '../../../nav/SimpleStack';
import { useCmsSession } from '../session';
import { InsightsScreen } from './InsightsScreen';
import { RequestsAdmin } from './RequestsAdmin';

/** Lane V8's screens for the content area. AdminCmsHome spreads these inside its marked V8 block. */
export const V8_SCREENS: Record<string, React.ComponentType<any>> = { requestsAdmin: RequestsAdmin, insights: InsightsScreen };
export const V8_TITLES: Record<string, string> = { requestsAdmin: 'Book requests', insights: 'Insights' };

const Link: React.FC<{ id: string; label: string; to: string }> = ({ id, label, to }) => {
  const stack = useStack();
  return (
    <Pressable testID={id} onPress={() => stack.push(to)} className="bg-white rounded-xl p-3 mb-2">
      <Text className="text-sm font-bold text-sky-700">{label}</Text>
    </Pressable>
  );
};

/** Two home links, admin only (the routes behind them are admin-only on the server too). */
export const V8Links: React.FC = () => {
  const { role } = useCmsSession();
  if (role !== 'admin') return null;
  return (
    <>
      <Link id="link-requests" label="Book requests" to="requestsAdmin" />
      <Link id="link-insights" label="Insights and roadmap gaps" to="insights" />
    </>
  );
};
