import React from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import {
  ChevronRightIcon,
  LogoutArrowCircleIcon,
  ProfileAvatar,
  TermsDocIcon
} from '../../components/icons/AdminIcons';
import { UserProfile } from '../../types';

interface AdminProfileTabProps {
  safeTopPadding: number;
  currentAdmin: UserProfile | null;
  onOpenTerms: () => void;
  /** When given, a "Print QR labels" row is shown. */
  onOpenLabels?: () => void;
  /** When given, a "Shelf tools" row (setup and audit) is shown. */
  onOpenShelfTools?: () => void;
  onSignOut: () => void;
}

export const AdminProfileTab: React.FC<AdminProfileTabProps> = ({
  safeTopPadding,
  currentAdmin,
  onOpenTerms,
  onOpenLabels,
  onOpenShelfTools,
  onSignOut
}) => {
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
      <Text className="text-xl font-black text-slate-900 tracking-tight mb-8">
        Profile
      </Text>

      {/* Identity Section */}
      <View className="flex-row items-center mb-8">
        <View className="mr-6">
          <ProfileAvatar size={112} />
        </View>

        <View className="flex-1">
          <Text
            style={[
              { fontSize: 26, lineHeight: 32 },
              Platform.select({
                android: { fontFamily: 'sans-serif-black', fontWeight: '900' as const },
                default: { fontWeight: '900' as const }
              })
            ]}
            className="text-slate-900 tracking-tight"
            numberOfLines={2}
          >
            {currentAdmin?.name || 'Librarian'}
          </Text>
          <Text className="text-sm font-normal text-slate-400 mt-2" numberOfLines={1}>
            {currentAdmin?.email || 'librarian@college.edu'}
          </Text>
          <Text className="text-sm font-semibold text-slate-600 mt-1" numberOfLines={1}>
            {currentAdmin?.department || 'Central Library'} •{' '}
            {currentAdmin?.studentId || 'STAFF-001'}
          </Text>
        </View>
      </View>

      <View className="mx-5 h-[1px] bg-slate-300/60 my-3" />

      {/* Terms and Conditions & Log Out (No Stats, No Favorites) */}
      <View className="px-4">
        <Pressable
          onPress={onOpenTerms}
          style={({ pressed }) => [{ opacity: pressed ? 0.65 : 1 }]}
          className="flex-row items-center justify-between py-3.5"
        >
          <View className="flex-row items-center">
            <TermsDocIcon color="#334155" />
            <Text className="text-sm font-bold text-slate-800 ml-3">
              Terms and Conditions
            </Text>
          </View>
          <ChevronRightIcon color="#64748b" />
        </Pressable>

        {onOpenLabels ? (
          <Pressable
            onPress={onOpenLabels}
            style={({ pressed }) => [{ opacity: pressed ? 0.65 : 1 }]}
            className="flex-row items-center justify-between py-3.5"
          >
            <View className="flex-row items-center">
              <TermsDocIcon color="#334155" />
              <Text className="text-sm font-bold text-slate-800 ml-3">Print QR labels</Text>
            </View>
            <ChevronRightIcon color="#64748b" />
          </Pressable>
        ) : null}

        {onOpenShelfTools ? (
          <Pressable
            onPress={onOpenShelfTools}
            style={({ pressed }) => [{ opacity: pressed ? 0.65 : 1 }]}
            className="flex-row items-center justify-between py-3.5"
          >
            <View className="flex-row items-center">
              <TermsDocIcon color="#334155" />
              <Text className="text-sm font-bold text-slate-800 ml-3">Shelf tools</Text>
            </View>
            <ChevronRightIcon color="#64748b" />
          </Pressable>
        ) : null}

        <Pressable
          onPress={onSignOut}
          style={({ pressed }) => [{ opacity: pressed ? 0.65 : 1 }]}
          className="flex-row items-center py-3.5"
        >
          <LogoutArrowCircleIcon color="#dc2626" />
          <Text className="text-sm font-bold text-rose-600 ml-3">Log Out</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
};
