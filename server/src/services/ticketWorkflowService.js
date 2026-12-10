import { ACTIVE_STATUSES, STAFF_ROLES, STATUS_TRANSITIONS, User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { emitIncidentDeclared, emitIncidentEnded, emitTicketUpdated } from '../socket/emitters.js';
import {
  notifyAssigned,
  notifyIncidentDeclared,
  notifySatisfaction,
  notifyStatusChanged,
} from './notificationService.js';
import { findTicketForUser, isStaff, populateTicket, withPeople } from './ticketAccess.js';

/**
 * Enregistre puis diffuse (US07) : les participants qui ont le ticket ouvert le voient changer
 * sans recharger, les listes (file, « Mes tickets ») sont prévenues.
 */
export async function saveAndBroadcast(ticket) {
  await ticket.save();
  await populateTicket(ticket);
  const { people } = await withPeople(ticket);
  emitTicketUpdated(ticket, people);
  return ticket;
}

/** RG2 — transitions qu'un utilisateur (non support) peut faire sur SON ticket. */
const USER_TRANSITIONS = Object.freeze({
  resolved: ['closed', 'in_progress'], // confirmer la résolution, ou rouvrir
});

/**
 * US05 — Changement de statut.
 *  RG2 : seul le support change le statut, sauf fermeture / réouverture d'un ticket résolu par son auteur
 *  RG3 : transitions autorisées (STATUS_TRANSITIONS)
 *  RG4 : passage « en cours » sans assigné → assigné au technicien qui agit
 *  RG5 : chaque changement est historisé
 *  RG11 : passer un ticket à « résolu » exige une note de résolution (ce qui a été fait) : elle
 *         informe le demandeur et reste dans l'historique, même si le ticket est rouvert
 * Statut, historique et dates sont modifiés puis enregistrés en UNE écriture (ticket.save()).
 */
export const MIN_RESOLUTION_LENGTH = 10;

export async function changeStatus(ticketId, newStatus, actor, { resolution } = {}) {
  const ticket = await findTicketForUser(ticketId, actor);
  const from = ticket.status;

  const allowed = STATUS_TRANSITIONS[from];
  if (!allowed.includes(newStatus)) {
    throw new AppError(
      409,
      'INVALID_TRANSITION',
      `Transition non autorisée : ${from} → ${newStatus}`,
      { from, to: newStatus, allowed },
    );
  }

  if (!isStaff(actor) && !USER_TRANSITIONS[from]?.includes(newStatus)) {
    throw AppError.forbidden(
      'Seul le support peut changer ce statut (vous pouvez fermer ou rouvrir un ticket résolu)',
    );
  }

  const note = typeof resolution === 'string' ? resolution.trim() : '';
  if (newStatus === 'resolved' && note.length < MIN_RESOLUTION_LENGTH) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Une note de résolution est requise', {
      resolution: `Expliquez ce qui a été fait (${MIN_RESOLUTION_LENGTH} caractères au moins)`,
    });
  }

  const now = new Date();
  ticket.status = newStatus;
  ticket.history.push({
    action: 'status_changed',
    from,
    to: newStatus,
    by: actor._id,
    at: now,
    ...(newStatus === 'resolved' && { note }),
  });
  if (newStatus === 'resolved') ticket.resolution = { note, by: actor._id, at: now };
  if (from === 'resolved' && newStatus === 'in_progress') ticket.resolution = null; // rouvert : la note reste dans l'historique

  // RG4 — prise en charge automatique
  if (newStatus === 'in_progress' && !ticket.assignedTo && isStaff(actor)) {
    ticket.assignedTo = actor._id;
    ticket.history.push({
      action: 'assigned',
      from: null,
      to: String(actor._id),
      by: actor._id,
      at: now,
    });
  }

  // Dates de suivi (statistiques de délais)
  if (newStatus === 'in_progress' && !ticket.firstResponseAt) ticket.firstResponseAt = now;
  if (newStatus === 'resolved') ticket.resolvedAt = now;
  if (from === 'resolved' && newStatus === 'in_progress') ticket.resolvedAt = null; // réouverture
  if (newStatus === 'closed') ticket.closedAt = now;

  // US22 — un incident annoncé prend fin à la résolution : le bandeau est retiré partout
  const endsIncident = !ACTIVE_STATUSES.includes(newStatus) && hasActiveIncident(ticket);
  if (endsIncident) endIncidentOn(ticket, actor, now);

  await saveAndBroadcast(ticket);
  if (endsIncident) emitIncidentEnded(ticket._id);
  await notifyStatusChanged(ticket, actor); // F10 — demandeur, assigné et rattachés prévenus
  return ticket;
}

/**
 * US05 — Assignation (revue Sprint 5).
 *  - un technicien peut prendre un ticket libre, ou attribuer un ticket LIBRE ou LE SIEN à n'importe
 *    quel membre actif du support (répartition de la charge, passage de relais) ou le libérer (null) ;
 *    il ne retire pas un ticket à un collègue : c'est au collègue de le passer, ou à l'admin d'arbitrer
 *  - un administrateur peut assigner à n'importe quel membre actif du support, ou désassigner (null)
 *  - un ticket fermé ne peut plus être réassigné
 *  - US11 : le membre du support à qui un autre assigne le ticket reçoit une notification « ticket_assigned »
 * @param assigneeId  ObjectId, 'me' ou null
 */
export async function assignTicket(ticketId, assigneeId, actor) {
  if (!isStaff(actor)) throw AppError.forbidden('Seul le support peut assigner un ticket');

  const ticket = await findTicketForUser(ticketId, actor);
  if (ticket.status === 'closed') {
    throw new AppError(409, 'TICKET_CLOSED', 'Un ticket fermé ne peut plus être assigné');
  }

  const targetId = assigneeId === 'me' ? String(actor._id) : assigneeId;

  // Un technicien n'agit que sur un ticket libre ou le sien : jamais sur celui d'un collègue
  if (actor.role === 'technician' && ticket.assignedTo && !ticket.assignedTo.equals(actor._id)) {
    throw new AppError(
      409,
      'ALREADY_ASSIGNED',
      'Ce ticket est pris en charge par un collègue : demandez-lui de vous le passer',
    );
  }

  if (targetId !== null) {
    const assignee = await User.findById(targetId);
    if (!assignee || !assignee.isActive || !STAFF_ROLES.includes(assignee.role)) {
      throw new AppError(
        400,
        'INVALID_ASSIGNEE',
        'Le ticket ne peut être assigné qu’à un membre actif du support',
      );
    }
  }

  const previous = ticket.assignedTo ? String(ticket.assignedTo) : null;
  if (previous === targetId) return populateTicket(ticket); // déjà assigné : rien à faire

  const now = new Date();
  ticket.assignedTo = targetId;
  ticket.history.push({ action: 'assigned', from: previous, to: targetId, by: actor._id, at: now });
  if (targetId && !ticket.firstResponseAt) ticket.firstResponseAt = now;

  await saveAndBroadcast(ticket);
  if (targetId && targetId !== String(actor._id)) await notifyAssigned(ticket, targetId, actor);
  return ticket;
}

/**
 * US12 — Changement de priorité par le support (le demandeur la choisit à la création, US02).
 *  - support uniquement : le demandeur reçoit 403 sur son ticket (404 sur celui d'un autre, RG1)
 *  - ticket fermé : 409 TICKET_CLOSED
 *  - priorityRank resynchronisé par le modèle (hook pre('validate')), donc le tri de la file suit
 *  - entrée d'historique « priority_changed » (RG5) ; même priorité → rien à faire
 */
export async function changePriority(ticketId, priority, actor) {
  const ticket = await findTicketForUser(ticketId, actor);
  if (!isStaff(actor)) throw AppError.forbidden('Seul le support peut changer la priorité');
  if (ticket.status === 'closed') {
    throw new AppError(409, 'TICKET_CLOSED', 'La priorité d’un ticket fermé ne peut plus changer');
  }

  const from = ticket.priority;
  if (from === priority) return populateTicket(ticket);

  ticket.priority = priority;
  ticket.history.push({
    action: 'priority_changed',
    from,
    to: priority,
    by: actor._id,
    at: new Date(),
  });
  return saveAndBroadcast(ticket);
}

/**
 * US19 — Note de satisfaction (1 à 5, commentaire facultatif) donnée par le demandeur, une seule
 * fois, sur son ticket fermé. Historisée ; le technicien assigné est notifié.
 */
export async function rateTicket(ticketId, { rating, comment }, actor) {
  const ticket = await findTicketForUser(ticketId, actor);
  if (!ticket.createdBy.equals(actor._id)) {
    throw AppError.forbidden('Seul le demandeur peut noter la résolution de son ticket');
  }
  if (ticket.status !== 'closed') {
    throw new AppError(409, 'TICKET_NOT_CLOSED', 'Le ticket doit être fermé pour être noté');
  }
  if (ticket.satisfaction) {
    throw new AppError(409, 'ALREADY_RATED', 'Vous avez déjà noté ce ticket');
  }
  const now = new Date();
  const text = typeof comment === 'string' ? comment.trim() : '';
  ticket.satisfaction = { rating, ...(text && { comment: text }), at: now };
  ticket.history.push({
    action: 'satisfaction_rated',
    to: String(rating),
    by: actor._id,
    at: now,
  });
  await saveAndBroadcast(ticket);
  await notifySatisfaction(ticket, actor);
  return ticket;
}

/** US22 — un incident est annoncé et pas encore terminé. */
const hasActiveIncident = (ticket) =>
  Boolean(ticket.incident?.declaredAt && !ticket.incident.endedAt);

function endIncidentOn(ticket, actor, at) {
  ticket.incident.endedAt = at;
  ticket.history.push({ action: 'incident_ended', by: actor._id, at });
}

/** Résumé public d'un incident annoncé (diffusé à tous : aucune donnée personnelle). */
const publicIncident = (ticket) => ({
  ticketId: String(ticket._id),
  reference: ticket.reference,
  title: ticket.title,
  category: ticket.category,
  message: ticket.incident.message,
  declaredAt: ticket.incident.declaredAt,
  reports: ticket.impactCount + 1,
});

/**
 * US22 — le support annonce un incident en cours : bandeau temps réel chez TOUS les utilisateurs
 * connectés, notification au demandeur et aux personnes rattachées, entrée d'historique (RG5).
 */
export async function declareIncident(ticketId, message, actor) {
  const ticket = await findTicketForUser(ticketId, actor);
  if (!ACTIVE_STATUSES.includes(ticket.status)) {
    throw AppError.conflict('Ce ticket est résolu ou fermé', 'TICKET_NOT_ACTIVE');
  }
  if (hasActiveIncident(ticket)) {
    throw AppError.conflict(
      'Un incident est déjà annoncé sur ce ticket',
      'INCIDENT_ALREADY_DECLARED',
    );
  }
  const now = new Date();
  ticket.incident = { declaredAt: now, declaredBy: actor._id, message: message ?? '' };
  ticket.history.push({ action: 'incident_declared', by: actor._id, at: now });

  await saveAndBroadcast(ticket);
  emitIncidentDeclared(publicIncident(ticket));
  await notifyIncidentDeclared(ticket, actor);
  return ticket;
}

/** US22 — fin de l'annonce sans résoudre le ticket (annonce prématurée, service rétabli à confirmer). */
export async function endIncident(ticketId, actor) {
  const ticket = await findTicketForUser(ticketId, actor);
  if (!hasActiveIncident(ticket)) {
    throw AppError.conflict('Aucun incident annoncé sur ce ticket', 'NO_ACTIVE_INCIDENT');
  }
  endIncidentOn(ticket, actor, new Date());
  await saveAndBroadcast(ticket);
  emitIncidentEnded(ticket._id);
  return ticket;
}
