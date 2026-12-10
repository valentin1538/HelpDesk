import { STAFF_ROLES, Ticket, User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';

export const isStaff = (user) => STAFF_ROLES.includes(user.role);

/**
 * Charge un ticket en appliquant RG1 : un utilisateur ne voit que ses propres tickets,
 * le support (technician / admin) les voit tous.
 * Un ticket d'un autre utilisateur renvoie 404 (et non 403) : on ne révèle pas son existence.
 *
 * Réutilisable par toutes les routes /api/tickets/:id (détail, statut, commentaires…).
 * `readOnly` : lecture seule (détail, liste des commentaires, room temps réel) — ouverte aussi
 * aux personnes rattachées à l'incident (US22).
 */
export async function findTicketForUser(ticketId, user, { readOnly = false } = {}) {
  const ticket = await Ticket.findById(ticketId);
  if (!ticket) throw AppError.notFound('Ticket introuvable');

  const allowed =
    isStaff(user) ||
    ticket.createdBy.equals(user._id) ||
    // US22 — une personne rattachée suit l'incident (détail, fil public, temps réel)
    // mais n'agit pas dessus : ni commentaire, ni fermeture, ni réouverture.
    (readOnly && isImpacted(ticket, user));
  if (!allowed) throw AppError.notFound('Ticket introuvable');
  return ticket;
}

/** US22 — l'utilisateur s'est rattaché à ce ticket (« Je suis aussi impacté »). */
export const isImpacted = (ticket, user) =>
  ticket.impacted.some((entry) => String(entry.user?._id ?? entry.user) === String(user._id));

/** Champs des utilisateurs renvoyés avec un ticket (jamais le mot de passe). */
export const USER_PUBLIC_FIELDS = 'firstName lastName email role';

export function populateTicket(ticket) {
  return ticket.populate([
    { path: 'createdBy', select: USER_PUBLIC_FIELDS },
    { path: 'assignedTo', select: USER_PUBLIC_FIELDS },
    { path: 'history.by', select: 'firstName lastName role' },
    { path: 'resolution.by', select: 'firstName lastName role' },
    { path: 'attachments.uploadedBy', select: 'firstName lastName role' },
  ]);
}

/**
 * Annuaire des personnes citées dans l'historique d'assignation (les champs from / to n'y sont
 * que des identifiants) : { ticket, people } permet au client d'afficher un historique lisible.
 * Utilisé par le détail (GET) et par l'événement temps réel `ticket:updated`.
 */
export async function withPeople(ticket) {
  const ids = new Set();
  for (const entry of ticket.history) {
    if (entry.action !== 'assigned') continue;
    if (entry.from) ids.add(entry.from);
    if (entry.to) ids.add(entry.to);
  }
  const users = ids.size
    ? await User.find({ _id: { $in: [...ids] } }).select('firstName lastName role')
    : [];
  const people = Object.fromEntries(
    users.map((u) => [
      String(u._id),
      { firstName: u.firstName, lastName: u.lastName, role: u.role },
    ]),
  );
  return { ticket, people };
}
