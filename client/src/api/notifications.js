import http from './http.js';

// US15 — GET /api/notifications?status=unread|all&page=&limit= → { notifications, pagination, unreadCount }
export async function listNotifications({ status = 'all', page = 1, limit = 10 } = {}) {
  const { data } = await http.get('/notifications', { params: { status, page, limit } });
  return data;
}

// US15 — PATCH /api/notifications/:id/read → { notification, unreadCount }
export async function markNotificationRead(id) {
  const { data } = await http.patch(`/notifications/${id}/read`);
  return data;
}

// US15 — PATCH /api/notifications/read-all → { updated, unreadCount }
export async function markAllNotificationsRead() {
  const { data } = await http.patch('/notifications/read-all');
  return data;
}
