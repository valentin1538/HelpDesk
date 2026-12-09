import { Notification, STAFF_ROLES, User } from '../models/index.js';
import { emitNotification, emitNotificationsRead } from '../socket/emitters.js';
import { AppError } from '../utils/AppError.js';

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

/** Libellés des statuts dans les messages (le client affiche le message tel quel). */
const STATUS_LABELS = Object.freeze({
  open: 'Ouvert',
  in_progress: 'En cours',
  waiting_user: 'En attente',
  resolved: 'Résolu',
  closed: 'Fermé',
});

const idOf = (ref) => (ref ? String(ref._id ?? ref) : null);
// titre ≤ 120 caractères : chaque message reste sous la limite de 300 du schéma
const ticketLabel = (ticket) => `${ticket.reference} « ${ticket.title} »`;

/**
 * Enregistre une notification par destinataire puis la pousse en temps réel (`notification:new`).
 * L'action métier est déjà enregistrée quand on arrive ici : un échec est journalisé,
 * jamais remonté au client (la requête a réussi).
 */
async function notify(recipientIds, { type, ticket, message }, actor) {
  const recipients = [...new Set(recipientIds.filter(Boolean).map(String))].filter(
    (id) => id !== String(actor._id), // on ne se notifie jamais soi-même
  );
  if (recipients.length === 0) return;
  try {
    const notifications = await Notification.insertMany(
      recipients.map((recipient) => ({ recipient, type, ticket: ticket._id, message })),
    );
    for (const notification of notifications) emitNotification(notification);
  } catch (err) {
    console.error(`Notification « ${type} » non enregistrée :`, err.message);
  }
}

/** F10 — nouveau ticket : tout le support actif est prévenu. */
export async function notifyTicketCreated(ticket, author) {
  try {
    const staff = await User.find({ role: { $in: STAFF_ROLES }, isActive: true }).select('_id');
    await notify(
      staff.map((u) => u._id),
      {
        type: 'ticket_created',
        ticket,
        message: `${author.firstName} ${author.lastName} a déclaré ${ticketLabel(ticket)}`,
      },
      author,
    );
  } catch (err) {
    console.error('Notification de nouveau ticket non enregistrée :', err.message);
  }
}

/** US11 — le membre du support à qui un autre assigne le ticket. */
export function notifyAssigned(ticket, assigneeId, actor) {
  return notify(
    [assigneeId],
    {
      type: 'ticket_assigned',
      ticket,
      message: `${actor.firstName} vous a assigné ${ticketLabel(ticket)}`,
    },
    actor,
  );
}

/** Personnes rattachées à l'incident (US22). */
const impactedIds = (ticket) => (ticket.impacted ?? []).map((entry) => idOf(entry.user));

/**
 * F10 — changement de statut : le demandeur, l'assigné et (US22) les personnes rattachées,
 * sauf l'auteur du changement. Elles apprennent ainsi la résolution de l'incident.
 */
/** Début d'un texte pour un message de notification. */
const excerpt = (text, max = 80) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

export function notifyStatusChanged(ticket, actor) {
  return notify(
    [idOf(ticket.createdBy), idOf(ticket.assignedTo), ...impactedIds(ticket)],
    {
      type: 'status_changed',
      ticket,
      message:
        ticket.status === 'resolved' && ticket.resolution
          ? `${actor.firstName} a résolu ${ticketLabel(ticket)} : « ${excerpt(ticket.resolution.note)} »`
          : `${actor.firstName} a passé ${ticketLabel(ticket)} à « ${STATUS_LABELS[ticket.status]} »`,
    },
    actor,
  );
}

/**
 * F10 — réponse reçue : le demandeur et l'assigné.
 * RG6 : une note interne ne notifie jamais le demandeur, seulement l'assigné (support).
 */
export function notifyComment(ticket, comment, actor) {
  const recipients = comment.isInternal
    ? [idOf(ticket.assignedTo)]
    : [idOf(ticket.createdBy), idOf(ticket.assignedTo)];
  const verb = comment.isInternal ? 'a ajouté une note interne sur' : 'a répondu sur';
  return notify(
    recipients,
    { type: 'new_comment', ticket, message: `${actor.firstName} ${verb} ${ticketLabel(ticket)}` },
    actor,
  );
}

/** US19 — le technicien qui a traité le ticket reçoit la note du demandeur. */
export function notifySatisfaction(ticket, actor) {
  const { rating } = ticket.satisfaction;
  return notify(
    [idOf(ticket.assignedTo)],
    {
      type: 'satisfaction_rated',
      ticket,
      message: `${actor.firstName} a noté ${ticketLabel(ticket)} : ${rating}/5`,
    },
    actor,
  );
}

/** US22 — incident de masse annoncé : le demandeur et toutes les personnes rattachées. */
export function notifyIncidentDeclared(ticket, actor) {
  return notify(
    [idOf(ticket.createdBy), ...impactedIds(ticket)],
    {
      type: 'incident_declared',
      ticket,
      message: `${actor.firstName} a annoncé un incident en cours : ${ticketLabel(ticket)}`,
    },
    actor,
  );
}

const unreadCountOf = (user) => Notification.countDocuments({ recipient: user._id, read: false });

/**
 * US15 — Centre de notifications : les notifications de l'utilisateur connecté uniquement,
 * des plus récentes aux plus anciennes, avec le nombre de non lues (badge).
 *   status : 'unread' (non lues) | 'all' (défaut)
 */
export async function listNotifications(user, { status, page, limit } = {}) {
  const currentPage = Math.max(1, Number.parseInt(page, 10) || 1);
  const pageSize = Math.min(MAX_LIMIT, Math.max(1, Number.parseInt(limit, 10) || DEFAULT_LIMIT));
  const filter = { recipient: user._id };
  if (status === 'unread') filter.read = false;

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((currentPage - 1) * pageSize)
      .limit(pageSize),
    Notification.countDocuments(filter),
    unreadCountOf(user),
  ]);

  return {
    notifications,
    pagination: {
      page: currentPage,
      limit: pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
    unreadCount,
  };
}

/** Marquer une notification comme lue — 404 si elle n'appartient pas à l'utilisateur. */
export async function markRead(notificationId, user) {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, recipient: user._id },
    { read: true },
    { new: true },
  );
  if (!notification) throw AppError.notFound('Notification introuvable');
  const unreadCount = await unreadCountOf(user);
  emitNotificationsRead(user._id, { notificationId: String(notification._id), unreadCount });
  return { notification, unreadCount };
}

/** Tout marquer comme lu. */
export async function markAllRead(user) {
  const { modifiedCount } = await Notification.updateMany(
    { recipient: user._id, read: false },
    { read: true },
  );
  emitNotificationsRead(user._id, { notificationId: null, unreadCount: 0 });
  return { updated: modifiedCount, unreadCount: 0 };
}
