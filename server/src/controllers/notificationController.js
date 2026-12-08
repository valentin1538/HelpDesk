import * as notificationService from '../services/notificationService.js';

// GET /api/notifications?status=unread|all&page=&limit= → 200 { notifications, pagination, unreadCount }
export async function list(req, res) {
  const { status, page, limit } = req.query;
  res.json(await notificationService.listNotifications(req.user, { status, page, limit }));
}

// PATCH /api/notifications/:id/read → 200 { notification, unreadCount }
export async function markRead(req, res) {
  res.json(await notificationService.markRead(req.params.id, req.user));
}

// PATCH /api/notifications/read-all → 200 { updated, unreadCount }
export async function markAllRead(req, res) {
  res.json(await notificationService.markAllRead(req.user));
}
