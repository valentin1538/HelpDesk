import { STAFF_ROLES, Ticket, User } from '../models/index.js';
import { ACTIVE_STATUSES } from './ticketService.js';

/**
 * US11 — Membres actifs du support (techniciens et administrateurs), pour le sélecteur d'assignation
 * et le filtre « assigné à » de la file. Route propre à US11, indépendante de la gestion des comptes (US14).
 * Chaque membre est renvoyé avec sa charge : nombre de tickets à traiter qui lui sont assignés,
 * pour aider l'admin à répartir le travail.
 */
export async function listStaff() {
  const [members, loads] = await Promise.all([
    User.find({ role: { $in: STAFF_ROLES }, isActive: true })
      .select('firstName lastName role')
      .sort({ lastName: 1, firstName: 1 }),
    Ticket.aggregate([
      { $match: { status: { $in: ACTIVE_STATUSES }, assignedTo: { $ne: null } } },
      { $group: { _id: '$assignedTo', n: { $sum: 1 } } },
    ]),
  ]);
  const loadById = Object.fromEntries(loads.map((l) => [String(l._id), l.n]));

  return members.map((member) => ({
    _id: member._id,
    firstName: member.firstName,
    lastName: member.lastName,
    role: member.role,
    activeTickets: loadById[String(member._id)] ?? 0,
  }));
}
