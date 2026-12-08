import { ACTIVE_STATUSES, Ticket } from '../models/index.js';
import { emitTicketCreated } from '../socket/emitters.js';
import { notifyTicketCreated } from './notificationService.js';
import { findTicketForUser, isStaff, populateTicket, withPeople } from './ticketAccess.js';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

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
/**
 * Périmètre « Mes tickets » :
 *  - collaborateur : ses tickets ET ceux auxquels il s'est rattaché (US22, lecture seule)
 *  - support avec createdBy=me : les tickets qu'il a lui-même déclarés
 *  - support sinon : tous
 */
function scopeOf(user, onlyMine) {
  if (!isStaff(user)) return { $or: [{ createdBy: user._id }, { 'impacted.user': user._id }] };
  return onlyMine ? { createdBy: user._id } : {};
}

function buildFilter({ status, priority, category, assignedTo, createdBy, q }, user) {
  const scope = scopeOf(user, createdBy === 'me');
  const filter = {};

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
    const bySearch = { $or: reference ? [{ number: Number(reference[1]) }, byTitle] : [byTitle] };
    // deux $or (périmètre et recherche) : combinés par $and
    return { ...filter, $and: [scope, bySearch] };
  }
  return { ...filter, ...scope };
}

/**
 * Compteurs affichés au-dessus des listes (calculés sur le périmètre de la vue, sans les filtres) :
 *  - byStatus   : nombre de tickets par statut (onglets)
 *  - unassigned : tickets à traiter sans assigné (support uniquement)
 *  - mine       : tickets à traiter assignés à l'agent connecté (support uniquement)
 */
async function countTickets(user, onlyMine) {
  const scope = scopeOf(user, onlyMine);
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
      .select('-description -history -impacted') // impactCount suffit aux listes (US22)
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
  await populateTicket(ticket);
  emitTicketCreated(ticket); // US08 — la file du support se met à jour en direct
  await notifyTicketCreated(ticket, author); // F10 — notification persistée pour le support
  return ticket;
}

/**
 * US05 — Détail d'un ticket (RG1 : un utilisateur ne voit que les siens, 404 sinon).
 * Renvoie aussi `people` : nom des personnes citées dans l'historique (cf. withPeople).
 */
export async function getTicket(ticketId, user) {
  return withPeople(
    await populateTicket(await findTicketForUser(ticketId, user, { readOnly: true })),
  );
}
