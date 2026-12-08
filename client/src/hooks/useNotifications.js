import { useCallback, useEffect, useState } from 'react';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api/notifications.js';
import { useSocket, useSocketEvent } from './useSocket.js';

/**
 * US15 — État du centre de notifications.
 *  - filter      : 'all' | 'unread' (onglets)
 *  - unreadCount : badge, tenu à jour par `notification:new` et `notification:read`
 *                  (ce dernier synchronise les autres onglets ouverts du même utilisateur)
 *  - onNew       : appelé à chaque notification reçue en direct (toast)
 * Après une reconnexion Socket.io, la liste est rechargée pour rattraper ce qui a été manqué.
 */
export function useNotifications({ onNew } = {}) {
  const socket = useSocket();
  const [filter, setFilter] = useState('all');
  const [state, setState] = useState({ items: [], pagination: null, unreadCount: 0, error: null });
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listNotifications({ status: filter })
      .then(
        (data) =>
          !cancelled &&
          setState({
            items: data.notifications,
            pagination: data.pagination,
            unreadCount: data.unreadCount,
            error: null,
          }),
      )
      .catch((error) => !cancelled && setState((s) => ({ ...s, error })));
    return () => {
      cancelled = true;
    };
  }, [filter, reloadKey]);

  // Reconnexion : rattrapage
  useEffect(() => {
    if (!socket) return undefined;
    const resync = () => setReloadKey((k) => k + 1);
    socket.io.on('reconnect', resync);
    return () => socket.io.off('reconnect', resync);
  }, [socket]);

  useSocketEvent('notification:new', ({ notification }) => {
    setState((s) => ({
      ...s,
      items: [notification, ...s.items.filter((n) => n._id !== notification._id)],
      unreadCount: s.unreadCount + 1,
    }));
    onNew?.(notification);
  });

  useSocketEvent('notification:read', ({ notificationId, unreadCount }) => {
    setState((s) => ({
      ...s,
      unreadCount,
      items: s.items
        .map((n) =>
          notificationId === null || n._id === notificationId ? { ...n, read: true } : n,
        )
        // onglet « Non lues » : une notification lue en sort
        .filter((n) => filter === 'all' || !n.read),
    }));
  });

  const markRead = useCallback(async (id) => {
    const { unreadCount } = await markNotificationRead(id);
    setState((s) => ({
      ...s,
      unreadCount,
      items: s.items.map((n) => (n._id === id ? { ...n, read: true } : n)),
    }));
  }, []);

  const markAllRead = useCallback(async () => {
    await markAllNotificationsRead();
    setState((s) => ({
      ...s,
      unreadCount: 0,
      items: filter === 'unread' ? [] : s.items.map((n) => ({ ...n, read: true })),
    }));
  }, [filter]);

  const loadMore = useCallback(async () => {
    const { pagination } = state;
    if (!pagination || pagination.page >= pagination.totalPages) return;
    setLoadingMore(true);
    try {
      const data = await listNotifications({ status: filter, page: pagination.page + 1 });
      setState((s) => {
        // des notifications arrivées entre-temps décalent les pages : on écarte les doublons
        const shown = new Set(s.items.map((n) => n._id));
        return {
          ...s,
          items: [...s.items, ...data.notifications.filter((n) => !shown.has(n._id))],
          pagination: data.pagination,
          unreadCount: data.unreadCount,
        };
      });
    } catch (error) {
      setState((s) => ({ ...s, error }));
    } finally {
      setLoadingMore(false);
    }
  }, [state, filter]);

  return {
    ...state,
    filter,
    setFilter,
    hasMore: Boolean(state.pagination && state.pagination.page < state.pagination.totalPages),
    loadingMore,
    markRead,
    markAllRead,
    loadMore,
  };
}
