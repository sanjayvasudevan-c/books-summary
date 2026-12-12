import { useCallback, useEffect, useState } from 'react';
import {
  AppNotification,
  listMyNotifications,
  markNotificationRead,
  unreadCount
} from '../services/notificationRepository';

export function useNotifications(enabled = true) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await listMyNotifications());
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) reload();
  }, [enabled, reload]);

  const markRead = useCallback(async (id: string) => {
    setItems((cur) => cur.map((n) => (n.id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n)));
    try {
      await markNotificationRead(id);
    } catch {
      reload();
    }
  }, [reload]);

  return { items, unread: unreadCount(items), loading, error, reload, markRead };
}
