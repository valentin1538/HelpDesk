import { ACTIVE_STATUSES, MASS_INCIDENT_THRESHOLD, Ticket } from '../models/index.js';
import { emitIncidentDetected, emitTicketUpdated } from '../socket/emitters.js';
import { AppError } from '../utils/AppError.js';
import { isImpacted, isStaff, populateTicket, withPeople } from './ticketAccess.js';

/**
 * US22 — Incident de masse.
 *
 * Un « incident » est un ticket ordinaire auquel d'autres personnes se rattachent
 * (« Je suis aussi impacté ») au lieu de déclarer un doublon. Pas de collection à part :
 * le support traite toujours UN ticket (statut, assignation, commentaires), et les personnes
 * rattachées le suivent en lecture seule.
 */

/** Fenêtre des suggestions : un incident « récent » a été déclaré il y a moins de 7 jours. */
const SIMILAR_WINDOW_DAYS = 7;
const SIMILAR_LIMIT = 5;
const DAY = 24 * 60 * 60 * 1000;

/** Incident annoncé par le support et pas encore terminé. */
const DECLARED = { 'incident.declaredAt': { $ne: null }, 'incident.endedAt': null };

/**
 * Tickets qu'un collaborateur peut se voir proposer (exception encadrée à RG1, cf. dossier technique) :
 * seuls le titre, la catégorie et le nombre de signalements sont exposés, jamais la description ni
 * le demandeur. Les demandes d'accès (comptes, droits) sont personnelles par nature : exclues, sauf
 * incident annoncé par le support.
 */
const suggestable = (since) => ({
  $or: [{ createdAt: { $gte: since }, category: { $ne: 'access' } }, DECLARED],
});

/**
 * Mots qui décrivent un dysfonctionnement sans dire QUOI est touché : absents de la liste des mots
 * vides français de MongoDB, ils rapprocheraient « Internet ne marche plus » de « Teams : plus de
 * notifications ». Retirés de la recherche (pas de la saisie).
 */
const FILLER_WORDS = new Set(
  'plus pas ne n marche marchent fonctionne fonctionnent fonctionnement probleme problème souci bug panne bloque bloqué bloquée impossible depuis toujours encore tres très tout tous toute toutes rien aucun aucune'.split(
    ' ',
  ),
);
const MIN_SCORE = 1;

/** Termes utiles du titre saisi (mots de 2 lettres et plus, hors mots de remplissage). */
function searchTerms(title) {
  return title
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 2 && !FILLER_WORDS.has(word))
    .join(' ');
}

const referenceOf = (number) => `HD-${String(number).padStart(4, '0')}`;
const truthy = (path) => ({ $ne: [{ $ifNull: [path, null] }, null] });

/**
 * Incidents ouverts similaires, proposés pendant la saisie d'un ticket.
 * Aggregation Pipeline : recherche plein texte (index `ticket_text`, racinisation française),
 * pertinence ×1,5 si même catégorie, incidents annoncés en premier.
 */
export async function findSimilar({ title, category }, user) {
  const terms = searchTerms(title);
  if (!terms) return [];
  const since = new Date(Date.now() - SIMILAR_WINDOW_DAYS * DAY);
  const results = await Ticket.aggregate([
    {
      $match: {
        $text: { $search: terms },
        status: { $in: ACTIVE_STATUSES },
        createdBy: { $ne: user._id },
        ...suggestable(since),
      },
    },
    { $addFields: { textScore: { $meta: 'textScore' } } },
    // Un mot du TITRE au moins (poids 3, score ≥ ~1,7) : une simple mention dans une description
    // (score ≈ 0,6) n'est pas un incident similaire (mesuré sur la base de démonstration)
    { $match: { textScore: { $gte: MIN_SCORE } } },
    {
      $addFields: {
        declared: {
          $and: [truthy('$incident.declaredAt'), { $not: [truthy('$incident.endedAt')] }],
        },
        score: {
          $multiply: ['$textScore', { $cond: [{ $eq: ['$category', category] }, 1.5, 1] }],
        },
      },
    },
    { $sort: { declared: -1, score: -1 } },
    { $limit: SIMILAR_LIMIT },
    {
      $project: {
        number: 1,
        title: 1,
        category: 1,
        status: 1,
        createdAt: 1,
        declared: 1,
        message: { $cond: ['$declared', '$incident.message', null] },
        reports: { $add: ['$impactCount', 1] },
        impactedByMe: { $in: [user._id, { $ifNull: ['$impacted.user', []] }] },
      },
    },
  ]);
  return results.map(({ number, ...rest }) => ({ ...rest, reference: referenceOf(number) }));
}

/**
 * « Je suis aussi impacté » : rattache l'utilisateur au ticket au lieu de créer un doublon.
 * Une seule écriture atomique ($push + $inc, conditions dans le filtre) : deux clics simultanés
 * ne rattachent pas deux fois la même personne et le compteur reste exact.
 */
export async function joinIncident(ticketId, user) {
  const since = new Date(Date.now() - SIMILAR_WINDOW_DAYS * DAY);
  const ticket = await Ticket.findOneAndUpdate(
    {
      _id: ticketId,
      status: { $in: ACTIVE_STATUSES },
      createdBy: { $ne: user._id },
      'impacted.user': { $ne: user._id },
      ...(isStaff(user) ? {} : suggestable(since)),
    },
    { $push: { impacted: { user: user._id, at: new Date() } }, $inc: { impactCount: 1 } },
    { new: true },
  );
  if (!ticket) await explainJoinRefusal(ticketId, user, since);

  await populateTicket(ticket);
  const { people } = await withPeople(ticket);
  emitTicketUpdated(ticket, people); // file, « Mes tickets » (demandeur et rattachés), détail ouvert
  if (ticket.impactCount + 1 === MASS_INCIDENT_THRESHOLD) emitIncidentDetected(ticket);
  return ticket;
}

/** Le filtre atomique n'a rien trouvé : on relit le ticket pour renvoyer la bonne erreur. */
async function explainJoinRefusal(ticketId, user, since) {
  const ticket = await Ticket.findById(ticketId);
  const visible =
    ticket &&
    (isStaff(user) ||
      (await Ticket.exists({ _id: ticketId, ...suggestable(since) })) ||
      ticket.createdBy.equals(user._id) ||
      isImpacted(ticket, user));
  if (!visible) throw AppError.notFound('Ticket introuvable');
  if (ticket.createdBy.equals(user._id)) {
    throw AppError.conflict('Vous avez vous-même déclaré ce ticket', 'OWN_TICKET');
  }
  if (isImpacted(ticket, user)) {
    throw AppError.conflict('Vous êtes déjà rattaché à cet incident', 'ALREADY_IMPACTED');
  }
  throw AppError.conflict('Ce ticket est résolu ou fermé', 'TICKET_NOT_ACTIVE');
}

/**
 * Support — incidents groupés affichés en tête de file : tickets à traiter qui atteignent le seuil
 * de signalements, ou annoncés comme incident en cours. Les annoncés d'abord, puis les plus signalés.
 */
export async function listMassIncidents() {
  const incidents = await Ticket.find({
    status: { $in: ACTIVE_STATUSES },
    $or: [{ impactCount: { $gte: MASS_INCIDENT_THRESHOLD - 1 } }, DECLARED],
  })
    .select('-description -history -impacted')
    .sort({ 'incident.declaredAt': -1, impactCount: -1, createdAt: 1 })
    .limit(20)
    .populate([
      { path: 'createdBy', select: 'firstName lastName' },
      { path: 'assignedTo', select: 'firstName lastName' },
    ]);
  return { incidents, threshold: MASS_INCIDENT_THRESHOLD };
}

/**
 * Bandeau : incidents annoncés en cours, pour TOUS les utilisateurs connectés.
 * Calculé pour l'utilisateur (déjà rattaché, demandeur) ; aucune donnée personnelle.
 */
export async function listActiveIncidents(user) {
  const tickets = await Ticket.find(DECLARED)
    .select('number title category status impactCount incident createdBy impacted.user')
    .sort({ 'incident.declaredAt': -1 });
  return tickets.map((ticket) => ({
    ticketId: ticket._id,
    reference: ticket.reference,
    title: ticket.title,
    category: ticket.category,
    status: ticket.status,
    message: ticket.incident.message,
    declaredAt: ticket.incident.declaredAt,
    reports: ticket.impactCount + 1,
    mine: ticket.createdBy.equals(user._id),
    impactedByMe: isImpacted(ticket, user),
  }));
}
