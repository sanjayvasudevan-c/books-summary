import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { Platform } from 'react-native';
import { auth, db } from '../config/firebase';
import { mergeTokens, PushStatus, registerForPush } from './pushService';

let handlerSet = false;

/** Wires the real Expo modules into registerForPush. Call once after sign-in on the student side. */
export async function registerPushForCurrentUser(): Promise<PushStatus> {
  if (Platform.OS === 'web') return 'unsupported_web';
  if (!handlerSet) {
    handlerSet = true;
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false })
    });
  }
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Library reminders',
      importance: Notifications.AndroidImportance.DEFAULT
    }).catch(() => undefined);
  }
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return registerForPush({
    platform: Platform.OS,
    isDevice: Device.isDevice,
    isExpoGo: Constants.executionEnvironment === 'storeClient',
    projectId: extra?.eas?.projectId,
    getPermission: async () => (await Notifications.getPermissionsAsync()).status,
    requestPermission: async () => (await Notifications.requestPermissionsAsync()).status,
    getToken: async (projectId) => (await Notifications.getExpoPushTokenAsync({ projectId })).data,
    saveToken: async (token) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('not signed in');
      const ref = doc(db, 'users', uid);
      const cur = ((await getDoc(ref)).data()?.pushTokens as string[] | undefined) ?? [];
      await updateDoc(ref, { pushTokens: mergeTokens(cur, token) });
    }
  });
}
