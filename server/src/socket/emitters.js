import { getIO } from './index.js';
import { rooms } from './rooms.js';

/**
 * Diffusion temps réel, appelée par les services APRÈS une écriture réussie en base.
 * L'API REST reste la seule source de vérité : un client qui rate un événement (déconnexion…)
 * retrouve l'état exact en rechargeant. Une erreur de diffusion ne fait jamais échouer la requête.
 *
 * Événements serveur → client :
 *  - ticket:created  { ticket }            → staff                    (US08 : nouveau ticket)
 *  - ticket:changed  { ticketId }          → staff + user:<demandeur> (listes à rafraîchir)
 *  - ticket:updated  { ticket, people }    → ticket:<id>              (US07 : détail ouvert)
 *  - comment:created { comment }           → ticket:<id>, ou ticket:<id>:staff pour une note interne (RG6)
 *  - notification:new  { notification }    → user:<destinataire>      (US15)
 *  - notification:read { notificationId, unreadCount } → user:<id>  (badge synchronisé entre onglets)
 *  - incident:detected { ticket }          → staff            (US22 : seuil de signalements atteint)
 *  - incident:declared { incident }        → tous les connectés (US22 : bandeau)
 *  - incident:ended    { ticketId }        → tous les connectés (US22 : bandeau retiré)
 */
function emit(targets, event, payload) {
  const io = getIO();
  if (!io) return;
  try {
    // targets null : tous les sockets connectés (tous authentifiés par le handshake)
    (targets ? io.to(targets) : io).emit(event, payload);
  } catch (err) {
    console.error(`Diffusion « ${event} » impossible :`, err.message);
  }
}

const plain = (doc) => (typeof doc?.toJSON === 'function' ? doc.toJSON() : doc);
const idOf = (ref) => String(ref?._id ?? ref);

/** Résumé d'un ticket pour les listes (mêmes champs que GET /api/tickets). */
function summary(ticket) {
  const data = { ...plain(ticket) };
  delete data.description;
  delete data.history;
  delete data.impacted;
  return data;
}

export function emitTicketCreated(ticket) {
  emit(rooms.staff, 'ticket:created', { ticket: summary(ticket) });
  emit([rooms.staff, rooms.user(idOf(ticket.createdBy))], 'ticket:changed', {
    ticketId: idOf(ticket),
  });
}

/** Statut, assignation ou priorité modifiés. `people` : annuaire de l'historique (cf. getTicket). */
export function emitTicketUpdated(ticket, people) {
  emit(rooms.ticket(idOf(ticket)), 'ticket:updated', { ticket: plain(ticket), people });
  // US22 — les personnes rattachées voient aussi le ticket dans « Mes tickets »
  const followers = [ticket.createdBy, ...(ticket.impacted ?? []).map((entry) => entry.user)];
  emit([rooms.staff, ...followers.map((id) => rooms.user(idOf(id)))], 'ticket:changed', {
    ticketId: idOf(ticket),
  });
}

export function emitCommentCreated(comment) {
  const ticketId = idOf(comment.ticket);
  const target = comment.isInternal ? rooms.ticketStaff(ticketId) : rooms.ticket(ticketId);
  emit(target, 'comment:created', { comment: plain(comment) });
}

/** US15 — nouvelle notification pour son destinataire (badge, liste, toast). */
export function emitNotification(notification) {
  emit(rooms.user(idOf(notification.recipient)), 'notification:new', {
    notification: plain(notification),
  });
}

/**
 * US15 — notifications lues : les autres onglets de l'utilisateur synchronisent leur badge.
 * `notificationId` null = toutes.
 */
export function emitNotificationsRead(userId, { notificationId, unreadCount }) {
  emit(rooms.user(idOf(userId)), 'notification:read', { notificationId, unreadCount });
}

/** US22 — un ticket atteint le seuil de signalements : le support est prévenu (toast, panneau). */
export function emitIncidentDetected(ticket) {
  emit(rooms.staff, 'incident:detected', { ticket: summary(ticket) });
}

/**
 * US22 — incident de masse annoncé / terminé : diffusé à TOUS les utilisateurs connectés.
 * Le contenu est volontairement réduit (aucune donnée personnelle) : chaque client recharge
 * ensuite GET /api/incidents/active, qui calcule ce qui le concerne (déjà rattaché…).
 */
export function emitIncidentDeclared(incident) {
  emit(null, 'incident:declared', { incident });
}

export function emitIncidentEnded(ticketId) {
  emit(null, 'incident:ended', { ticketId: idOf(ticketId) });
}
