import { ACTIVE_STATUSES, SLA_RUNNING_STATUSES, Ticket } from '../models/index.js';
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

/** Texte sans accents ni majuscules (comparaisons tolérantes). */
const fold = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** US20 — mots de la recherche (2 lettres et plus), 6 au plus. */
const searchWords = (search) =>
  search
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 2)
    .slice(0, MAX_SEARCH_WORDS);
const MAX_SEARCH_WORDS = 6;
const MAX_TEXT_HITS = 2000;

const ACCENTS = { a: 'aàâä', c: 'cç', e: 'eéèêë', i: 'iîï', o: 'oôö', u: 'uùûü', y: 'yÿ' };

/** US20 — motif qui accepte un mot avec ou sans accents (« reseau » ↔ « réseau »). */
const accentInsensitive = (word) =>
  [...fold(word)].map((ch) => (ACCENTS[ch] ? `[${ACCENTS[ch]}]` : escapeRegex(ch))).join('');

/**
 * US20 — Recherche plein texte (index `ticket_text` : titre + description, racinisation française,
 * sans accents ni casse). Chaque mot doit apparaître (ET) : une requête $text par mot, puis
 * intersection — « imprimante bureau » ne renvoie pas tout ce qui parle d'imprimante.
 * Renvoie les identifiants trouvés (null si aucun mot exploitable).
 */
async function fullTextIds(search) {
  const words = searchWords(search);
  if (words.length === 0) return null;
  const perWord = await Promise.all(
    words.map(async (word) => {
      // $text (racinisation : « certificats » → « certificat ») + motif sans accents : MongoDB
      // racinise avant d'ôter les accents, « comptabilite » ne trouverait pas « comptabilité »
      const pattern = new RegExp(accentInsensitive(word), 'i');
      const [stemmed, folded] = await Promise.all([
        Ticket.find({ $text: { $search: word } })
          .select('_id')
          .limit(MAX_TEXT_HITS)
          .lean(),
        Ticket.find({ $or: [{ title: pattern }, { description: pattern }] })
          .select('_id')
          .limit(MAX_TEXT_HITS)
          .lean(),
      ]);
      return [...stemmed, ...folded];
    }),
  );
  const [first, ...rest] = perWord.map((docs) => new Set(docs.map((d) => String(d._id))));
  return [...first].filter((id) => rest.every((set) => set.has(id)));
}

/**
 * US20 — Extrait de la description autour du premier mot trouvé, quand le titre ne contient pas
 * la recherche : l'agent comprend pourquoi le ticket est dans les résultats.
 */
function excerptFor(ticket, search) {
  const words = searchWords(search).map((w) => fold(w).slice(0, 5)); // ~ radical : « réseaux » → « resea »
  if (!ticket.description || words.length === 0) return undefined;
  const title = fold(ticket.title);
  if (words.every((w) => title.includes(w))) return undefined;
  const text = ticket.description.replace(/\s+/g, ' ');
  const folded = fold(text); // même longueur que le texte d'origine (accents retirés un à un)
  const at = Math.min(...words.map((w) => folded.indexOf(w)).filter((i) => i >= 0));
  if (!Number.isFinite(at)) return undefined;
  // commence au début d'un mot (pas « …r réseau »)
  const start = at > 50 ? text.indexOf(' ', at - 50) + 1 : 0;
  const end = Math.min(text.length, at + 90);
  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
}

async function buildFilter({ status, priority, category, assignedTo, createdBy, q, sla }, user) {
  const scope = scopeOf(user, createdBy === 'me');
  const filter = {};

  if (status) {
    const statuses = status.split(',');
    filter.status = statuses.length === 1 ? statuses[0] : { $in: statuses };
  }
  if (priority) filter.priority = priority;
  if (category) filter.category = category;

  // US18 — tickets en retard (support) : chrono en cours et échéance dépassée
  if (sla === 'overdue' && isStaff(user)) {
    const wanted = status ? status.split(',') : SLA_RUNNING_STATUSES;
    filter.status = { $in: wanted.filter((s) => SLA_RUNNING_STATUSES.includes(s)) };
    filter['sla.dueAt'] = { $lt: new Date() };
  }

  if (assignedTo && isStaff(user)) {
    if (assignedTo === 'me') filter.assignedTo = user._id;
    else if (assignedTo === 'none') filter.assignedTo = null;
    else filter.assignedTo = assignedTo;
  }

  const search = q?.trim();
  if (search) {
    // « HD-0042 », « hd42 » ou « 42 » → numéro ; début de mot dans le titre (« impri ») ;
    // US20 — tous les mots dans le titre ou la description (plein texte)
    const reference = /^(?:hd-?)?0*(\d{1,7})$/i.exec(search);
    const byTitle = { title: new RegExp(escapeRegex(search), 'i') };
    const textIds = await fullTextIds(search);
    const bySearch = {
      $or: [
        ...(reference ? [{ number: Number(reference[1]) }] : []),
        byTitle,
        ...(textIds?.length ? [{ _id: { $in: textIds } }] : []),
      ],
    };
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
  const [groups, unassigned, mine, overdue] = await Promise.all([
    Ticket.aggregate([{ $match: scope }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    isStaff(user)
      ? Ticket.countDocuments({ status: { $in: ACTIVE_STATUSES }, assignedTo: null })
      : null,
    isStaff(user)
      ? Ticket.countDocuments({ status: { $in: ACTIVE_STATUSES }, assignedTo: user._id })
      : null,
    // US18 — tickets en retard
    isStaff(user)
      ? Ticket.countDocuments({
          status: { $in: SLA_RUNNING_STATUSES },
          'sla.dueAt': { $lt: new Date() },
        })
      : null,
  ]);
  const byStatus = Object.fromEntries(groups.map((g) => [g._id, g.n]));
  return isStaff(user) ? { byStatus, unassigned, mine, overdue } : { byStatus };
}

/**
 * US03 / US04 — Liste paginée des tickets.
 * Une seule route pour les deux vues : le périmètre dépend du rôle (RG1), le tri par défaut aussi
 * (collaborateur : plus récents d'abord ; support : urgence puis ancienneté).
 * La description et l'historique ne sont pas renvoyés : la liste reste légère, le détail les charge.
 */
export async function listTickets(query, user) {
  const filter = await buildFilter(query, user);
  const search = query.q?.trim();
  const sortKey = query.sort ?? (isStaff(user) ? 'urgency' : 'recent');
  const currentPage = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const pageSize = Math.min(
    MAX_LIMIT,
    Math.max(1, Number.parseInt(query.limit, 10) || DEFAULT_LIMIT),
  );

  const [tickets, total, counts] = await Promise.all([
    Ticket.find(filter)
      // impactCount suffit aux listes (US22) ; la description ne sert qu'à l'extrait de recherche (US20)
      .select(search ? '-history -impacted' : '-description -history -impacted')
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
    tickets: search
      ? tickets.map((ticket) => {
          const json = ticket.toJSON();
          const excerpt = excerptFor(json, search);
          delete json.description; // les listes ne renvoient jamais la description entière
          return excerpt ? { ...json, excerpt } : json;
        })
      : tickets,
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
