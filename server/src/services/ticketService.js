import { Ticket, User } from '../models/index.js';
import { findTicketForUser, isStaff, populateTicket } from './ticketAccess.js';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

/** Statuts « à traiter » : ceux qui demandent encore une action du support. */
export const ACTIVE_STATUSES = Object.freeze(['open', 'in_progress', 'waiting_user']);

/**
 * Tris proposés :
 *  - recent  : du plus récent au plus ancien (« Mes tickets », index { createdBy, createdAt })
 *  - urgency : priorité décroissante puis ancienneté (file du support, index { status, priorityRank, createdAt })
 */
const SORTS = Object.freeze({
  recent: { createdAt: -1 },
  urgency: { priorityRank: -1, createdAt: 1 },
});

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Filtre commun à toutes les vues. RG1 : un collaborateur est TOUJOURS limité à ses tickets,
 * quels que soient les paramètres envoyés ; le filtre par assigné est réservé au support.
 */
function buildFilter({ status, priority, category, assignedTo, createdBy, q }, user) {
  // createdBy=me : « Mes tickets » d'un technicien ou d'un admin (les tickets qu'il a lui-même déclarés)
  const filter = !isStaff(user) || createdBy === 'me' ? { createdBy: user._id } : {};

  if (status) {
    const statuses = status.split(',');
    filter.status = statuses.length === 1 ? statuses[0] : { $in: statuses };
  }
  if (priority) filter.priority = priority;
  if (category) filter.category = category;

  if (assignedTo && isStaff(user)) {
    if (assignedTo === 'me') filter.assignedTo = user._id;
    else if (assignedTo === 'none') filter.assignedTo = null;
    else filter.assignedTo = assignedTo;
  }

  const search = q?.trim();
  if (search) {
    // « HD-0042 », « hd42 » ou « 42 » → recherche par numéro ; sinon dans le titre
    const reference = /^(?:hd-?)?0*(\d{1,7})$/i.exec(search);
    const byTitle = { title: new RegExp(escapeRegex(search), 'i') };
    filter.$or = reference ? [{ number: Number(reference[1]) }, byTitle] : [byTitle];
  }
  return filter;
}

/**
 * Compteurs affichés au-dessus des listes (calculés sur le périmètre de la vue, sans les filtres) :
 *  - byStatus   : nombre de tickets par statut (onglets)
 *  - unassigned : tickets à traiter sans assigné (support uniquement)
 *  - mine       : tickets à traiter assignés à l'agent connecté (support uniquement)
 */
async function countTickets(user, onlyMine) {
  const scope = !isStaff(user) || onlyMine ? { createdBy: user._id } : {};
  const [groups, unassigned, mine] = await Promise.all([
    Ticket.aggregate([{ $match: scope }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    isStaff(user)
      ? Ticket.countDocuments({ status: { $in: ACTIVE_STATUSES }, assignedTo: null })
      : null,
    isStaff(user)
      ? Ticket.countDocuments({ status: { $in: ACTIVE_STATUSES }, assignedTo: user._id })
      : null,
  ]);
  const byStatus = Object.fromEntries(groups.map((g) => [g._id, g.n]));
  return isStaff(user) ? { byStatus, unassigned, mine } : { byStatus };
}

/**
 * US03 / US04 — Liste paginée des tickets.
 * Une seule route pour les deux vues : le périmètre dépend du rôle (RG1), le tri par défaut aussi
 * (collaborateur : plus récents d'abord ; support : urgence puis ancienneté).
 * La description et l'historique ne sont pas renvoyés : la liste reste légère, le détail les charge.
 */
export async function listTickets(query, user) {
  const filter = buildFilter(query, user);
  const sortKey = query.sort ?? (isStaff(user) ? 'urgency' : 'recent');
  const currentPage = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const pageSize = Math.min(
    MAX_LIMIT,
    Math.max(1, Number.parseInt(query.limit, 10) || DEFAULT_LIMIT),
  );

  const [tickets, total, counts] = await Promise.all([
    Ticket.find(filter)
      .select('-description -history')
      .sort(SORTS[sortKey])
      .skip((currentPage - 1) * pageSize)
      .limit(pageSize)
      .populate([
        { path: 'createdBy', select: 'firstName lastName' },
        { path: 'assignedTo', select: 'firstName lastName' },
      ]),
    Ticket.countDocuments(filter),
    countTickets(user, query.createdBy === 'me'),
  ]);

  return {
    tickets,
    pagination: {
      page: currentPage,
      limit: pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
    counts,
  };
}

/**
 * US02 — Déclarer un incident.
 * Seuls les champs saisis par le demandeur sont repris (protection contre l'« assignation de masse ») :
 * statut, assigné, numéro, priorityRank, historique et dates sont TOUJOURS fixés par le serveur.
 *  - numéro HD-XXXX : Counter atomique (hook pre('save') du modèle, après validation → pas de trou)
 *  - priorityRank : calculé depuis la priorité (hook pre('validate'))
 *  - historique : entrée « created » ajoutée par le modèle
 */
export async function createTicket({ title, description, category, priority }, author) {
  const ticket = await Ticket.create({
    title,
    description,
    category,
    ...(priority && { priority }), // absente → « medium » par défaut (schéma)
    createdBy: author._id,
  });
  return populateTicket(ticket);
}

/**
 * US05 — Détail d'un ticket (RG1 : un utilisateur ne voit que les siens, 404 sinon).
 * Renvoie aussi `people` : nom des personnes citées dans l'historique d'assignation
 * (les champs from / to n'y sont que des identifiants), pour un historique lisible côté client.
 */
export async function getTicket(ticketId, user) {
  const ticket = await populateTicket(await findTicketForUser(ticketId, user));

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
