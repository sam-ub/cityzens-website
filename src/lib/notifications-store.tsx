'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  apiFetch,
  NOTIFICATIONS,
  type NotificationOut,
} from '@/lib/api';

type NotificationContextValue = {
  items: NotificationOut[];
  unread: number;
  loading: boolean;
  refresh: () => Promise<void>;
  markRead: (id: number) => Promise<void>;
  markAllRead: () => Promise<void>;
};

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function NotificationProvider({children}: {children: React.ReactNode}) {
  const [items, setItems] = useState<NotificationOut[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const stopped = useRef(false);
  const reconnectTimer = useRef<number | null>(null);
  const socket = useRef<WebSocket | null>(null);
  const retry = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const [nextItems, count] = await Promise.all([
        apiFetch<NotificationOut[]>(NOTIFICATIONS.list),
        apiFetch<{count: number}>(NOTIFICATIONS.unreadCount),
      ]);
      setItems(nextItems);
      setUnread(count.count);
    } catch {
      // Keep the last successfully loaded feed while reconnect/auth recovers.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    stopped.current = false;
    void refresh();

    async function connect() {
      if (stopped.current || document.visibilityState === 'hidden') return;
      try {
        const connection = await apiFetch<{ticket: string; url: string}>(
          NOTIFICATIONS.socketTicket,
          {method: 'POST'},
        );
        const separator = connection.url.includes('?') ? '&' : '?';
        const ws = new WebSocket(
          `${connection.url}${separator}ticket=${encodeURIComponent(connection.ticket)}`,
        );
        socket.current = ws;
        ws.onopen = () => {
          retry.current = 0;
          void refresh();
        };
        ws.onmessage = (event) => {
          try {
            const message = JSON.parse(event.data) as {
              event?: string;
              notification?: NotificationOut;
            };
            if (message.event !== 'notification' || !message.notification) return;
            setItems((current) => [
              message.notification!,
              ...current.filter((item) => item.id !== message.notification!.id),
            ]);
            setUnread((current) => current + (message.notification!.read_at ? 0 : 1));
          } catch {
            // Ignore malformed frames and leave the socket connected.
          }
        };
        ws.onclose = () => {
          if (stopped.current) return;
          const delay = Math.min(30_000, 1_000 * 2 ** retry.current++);
          reconnectTimer.current = window.setTimeout(() => void connect(), delay);
        };
      } catch {
        if (stopped.current) return;
        const delay = Math.min(30_000, 1_000 * 2 ** retry.current++);
        reconnectTimer.current = window.setTimeout(() => void connect(), delay);
      }
    }

    void connect();
    const heartbeat = window.setInterval(() => {
      if (socket.current?.readyState === WebSocket.OPEN) {
        socket.current.send('ping');
      }
    }, 25_000);
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (!socket.current || socket.current.readyState >= WebSocket.CLOSING) {
        void connect();
      }
      void refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onVisibility);
    return () => {
      stopped.current = true;
      window.clearInterval(heartbeat);
      if (reconnectTimer.current !== null) window.clearTimeout(reconnectTimer.current);
      socket.current?.close();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onVisibility);
    };
  }, [refresh]);

  const value = useMemo<NotificationContextValue>(() => ({
    items,
    unread,
    loading,
    refresh,
    async markRead(id) {
      const existing = items.find((item) => item.id === id);
      if (!existing || existing.read_at) return;
      const readAt = new Date().toISOString();
      setItems((current) => current.map((item) => (
        item.id === id ? {...item, read_at: readAt} : item
      )));
      setUnread((current) => Math.max(0, current - 1));
      try {
        const updated = await apiFetch<NotificationOut>(
          NOTIFICATIONS.markRead(id),
          {method: 'PATCH'},
        );
        setItems((current) => current.map((item) => item.id === id ? updated : item));
      } catch {
        await refresh();
      }
    },
    async markAllRead() {
      const readAt = new Date().toISOString();
      setItems((current) => current.map((item) => (
        item.read_at ? item : {...item, read_at: readAt}
      )));
      setUnread(0);
      try {
        await apiFetch<void>(NOTIFICATIONS.markAllRead, {method: 'POST'});
      } catch {
        await refresh();
      }
    },
  }), [items, loading, refresh, unread]);

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  const value = useContext(NotificationContext);
  if (!value) throw new Error('useNotifications must be used inside NotificationProvider');
  return value;
}
