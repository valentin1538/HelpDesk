import {
  ACTIVE_STATUSES,
  MASS_INCIDENT_THRESHOLD,
  SLA_RUNNING_STATUSES,
  SLA_TARGET_HOURS,
  STAFF_ROLES,
  Ticket,
  User,
} from '../models/index.js';

/** Périodes proposées (jours) : la semaine, le mois, le trimestre. */
export const PERIODS = Object.freeze([7, 30, 90]);
const HOUR = 60 * 60 * 1000;
/** Les jours sont comptés à l'heure de Paris, pas en UTC (un ticket de 00h30 appartient au bon jour). */
const TIMEZONE = 'Europe/Paris';

const hoursBetween = (start, end) => ({ $divide: [{ $subtract: [end, start] }, HOUR] });
const dayOf = (field) => ({
  $dateToString: { format: '%Y-%m-%d', date: field, timezone: TIMEZONE },
});
// Délai moyen et médian (la médiane résiste aux quelques tickets oubliés des semaines entières)
const delayStats = (hours) => ({
  avgHours: { $avg: hours },
  medianHours: { $median: { input: hours, method: 'approximate' } },
  count: { $sum: 1 },
});

const parisDate = new Intl.DateTimeFormat('fr-CA', { timeZone: TIMEZONE }); // AAAA-MM-JJ
const parisHour = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIMEZONE,
  hour: '2-digit',
  hourCycle: 'h23',
});

/** Jour (AAAA-MM-JJ) décalé de `offset` jours. */
function shiftDay(day, offset) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
}

/** Lundi de la semaine d'un jour (AAAA-MM-JJ). */
function mondayOf(day) {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 = dimanche
  return shiftDay(day, -((weekday + 6) % 7));
}

/**
 * Courbe : un point par jour jusqu'à un mois, par semaine au-delà (90 points quotidiens
 * seraient illisibles). Les jours sans ticket valent 0 : la courbe ne saute aucun jour.
 */
function buildTimeline(firstDay, days, createdPerDay, resolvedPerDay) {
  const granularity = days > 31 ? 'week' : 'day';
  const points = new Map();
  for (let i = 0; i < days; i += 1) {
    const day = shiftDay(firstDay, i);
    const key = granularity === 'week' ? mondayOf(day) : day;
    const point = points.get(key) ?? { date: key, created: 0, resolved: 0 };
    point.created += createdPerDay[day] ?? 0;
    point.resolved += resolvedPerDay[day] ?? 0;
    points.set(key, point);
  }
  return { granularity, timeline: [...points.values()] };
}

/** Minuit à Paris pour un jour donné, en instant UTC (Paris = UTC+1 ou UTC+2). */
function parisMidnight(day) {
  const utcMidnight = new Date(`${day}T00:00:00Z`);
  return new Date(utcMidnight.getTime() - Number(parisHour.format(utcMidnight)) * HOUR);
}

/**
 * US10 — Tableau de bord (Aggregation Pipeline).
 *
 * Une seule requête sur `tickets` :
 *  1. $match  — ne garde que les tickets utiles à la période : créés ou résolus depuis `from`,
 *               ou encore à traiter (le stock). Chaque branche du $or a son index (cf. Ticket.js).
 *  2. $facet  — calcule en parallèle, sur ce sous-ensemble, chaque bloc du tableau de bord.
 * Puis une requête sur `users` pour la charge : on part des membres du support (et non des
 * tickets) pour faire apparaître aussi ceux qui n'ont aucun ticket ($lookup vers tickets).
 */
export async function getOverview({ period } = {}) {
  const days = PERIODS.includes(Number(period)) ? Number(period) : 30;
  // Période en jours entiers (heure de Paris) : aujourd'hui et les `days - 1` jours précédents.
  // Les indicateurs et la courbe jour par jour portent ainsi exactement sur les mêmes tickets.
  const to = new Date();
  const firstDay = shiftDay(parisDate.format(to), -(days - 1));
  const from = parisMidnight(firstDay);
  const created = { $gte: ['$createdAt', from] };
  const resolvedInPeriod = { $gte: ['$resolvedAt', from] };

  const [facets] = await Ticket.aggregate([
    {
      $match: {
        $or: [
          { createdAt: { $gte: from } },
          { resolvedAt: { $gte: from } },
          { status: { $in: ACTIVE_STATUSES } },
          { 'satisfaction.at': { $gte: from } }, // US19 — notes données sur la période
        ],
      },
    },
    {
      $facet: {
        // Indicateurs clés
        totals: [
          {
            $group: {
              _id: null,
              created: { $sum: { $cond: [created, 1, 0] } },
              resolved: { $sum: { $cond: [resolvedInPeriod, 1, 0] } },
              backlog: { $sum: { $cond: [{ $in: ['$status', ACTIVE_STATUSES] }, 1, 0] } },
              unassigned: {
                $sum: {
                  $cond: [
                    {
                      $and: [{ $in: ['$status', ACTIVE_STATUSES] }, { $eq: ['$assignedTo', null] }],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ],
        // US18 — respect du délai cible : tickets résolus sur la période, par priorité
        sla: [
          { $match: { $expr: resolvedInPeriod } },
          {
            $group: {
              _id: '$priority',
              resolved: { $sum: 1 },
              breached: { $sum: { $cond: [{ $eq: ['$sla.breached', true] }, 1, 0] } },
            },
          },
        ],
        // US18 — tickets en retard en ce moment (chrono en cours, échéance dépassée)
        overdue: [
          { $match: { status: { $in: SLA_RUNNING_STATUSES }, 'sla.dueAt': { $lt: new Date() } } },
          { $count: 'n' },
        ],
        // US19 — notes de satisfaction données sur la période, par valeur (1 à 5)
        satisfaction: [
          { $match: { 'satisfaction.at': { $gte: from } } },
          { $group: { _id: '$satisfaction.rating', count: { $sum: 1 } } },
        ],
        // US22 — tickets évités : chaque rattachement (« Je suis aussi impacté ») sur la période
        // remplace un doublon qui aurait été déclaré. Un incident de masse atteint le seuil.
        incidents: [
          { $match: { impactCount: { $gt: 0 } } },
          { $unwind: '$impacted' },
          { $match: { $expr: { $gte: ['$impacted.at', from] } } },
          { $group: { _id: '$_id', joined: { $sum: 1 }, impactCount: { $first: '$impactCount' } } },
          {
            $group: {
              _id: null,
              avoided: { $sum: '$joined' },
              massIncidents: {
                $sum: {
                  $cond: [{ $gte: [{ $add: ['$impactCount', 1] }, MASS_INCIDENT_THRESHOLD] }, 1, 0],
                },
              },
            },
          },
        ],
        // Répartitions des tickets déclarés sur la période (statut actuel, catégorie, priorité)
        byStatus: [
          { $match: { $expr: created } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ],
        byCategory: [
          { $match: { $expr: created } },
          { $group: { _id: '$category', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ],
        byPriority: [
          { $match: { $expr: created } },
          { $group: { _id: '$priority', count: { $sum: 1 } } },
        ],
        // Délai de résolution des tickets résolus sur la période, global puis par catégorie
        resolution: [
          { $match: { $expr: resolvedInPeriod } },
          { $group: { _id: null, ...delayStats(hoursBetween('$createdAt', '$resolvedAt')) } },
        ],
        resolutionByCategory: [
          { $match: { $expr: resolvedInPeriod } },
          {
            $group: { _id: '$category', ...delayStats(hoursBetween('$createdAt', '$resolvedAt')) },
          },
          { $sort: { avgHours: -1 } },
        ],
        // Délai de prise en charge des tickets déclarés sur la période
        firstResponse: [
          { $match: { $expr: created, firstResponseAt: { $ne: null } } },
          { $group: { _id: null, ...delayStats(hoursBetween('$createdAt', '$firstResponseAt')) } },
        ],
        // Courbes jour par jour : déclarés et résolus
        createdPerDay: [
          { $match: { $expr: created } },
          { $group: { _id: dayOf('$createdAt'), count: { $sum: 1 } } },
        ],
        resolvedPerDay: [
          { $match: { $expr: resolvedInPeriod } },
          { $group: { _id: dayOf('$resolvedAt'), count: { $sum: 1 } } },
        ],
      },
    },
  ]);

  // Charge actuelle de chaque membre actif du support (tickets à traiter, par statut)
  const workload = await User.aggregate([
    { $match: { role: { $in: STAFF_ROLES }, isActive: true } },
    {
      $lookup: {
        from: 'tickets',
        localField: '_id',
        foreignField: 'assignedTo', // index { assignedTo, status }
        pipeline: [
          { $match: { status: { $in: ACTIVE_STATUSES } } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ],
        as: 'tickets',
      },
    },
    {
      $project: {
        firstName: 1,
        lastName: 1,
        role: 1,
        byStatus: {
          $arrayToObject: {
            $map: { input: '$tickets', in: { k: '$$this._id', v: '$$this.count' } },
          },
        },
        total: { $sum: '$tickets.count' },
      },
    },
    { $sort: { total: -1, lastName: 1 } },
  ]);

  const counts = (list) => Object.fromEntries(list.map((g) => [g._id, g.count]));
  const delay = ([group]) =>
    group
      ? {
          avgHours: round(group.avgHours),
          medianHours: round(group.medianHours),
          count: group.count,
        }
      : { avgHours: null, medianHours: null, count: 0 };
  const createdPerDay = counts(facets.createdPerDay);
  const resolvedPerDay = counts(facets.resolvedPerDay);

  return {
    period: { days, from, to },
    totals: facets.totals[0]
      ? omitId(facets.totals[0])
      : { created: 0, resolved: 0, backlog: 0, unassigned: 0 },
    incidents: facets.incidents[0] ? omitId(facets.incidents[0]) : { avoided: 0, massIncidents: 0 },
    satisfaction: satisfactionSummary(facets.satisfaction),
    sla: slaSummary(facets.sla, facets.overdue[0]?.n ?? 0),
    byStatus: counts(facets.byStatus),
    byCategory: facets.byCategory.map((g) => ({ category: g._id, count: g.count })),
    byPriority: counts(facets.byPriority),
    resolution: delay(facets.resolution),
    resolutionByCategory: facets.resolutionByCategory.map((g) => ({
      category: g._id,
      ...delay([g]),
    })),
    firstResponse: delay(facets.firstResponse),
    ...buildTimeline(firstDay, days, createdPerDay, resolvedPerDay),
    workload: workload.map((w) => ({
      user: { _id: w._id, firstName: w.firstName, lastName: w.lastName, role: w.role },
      open: w.byStatus.open ?? 0,
      in_progress: w.byStatus.in_progress ?? 0,
      waiting_user: w.byStatus.waiting_user ?? 0,
      total: w.total,
    })),
  };
}

/**
 * US18 — { respectedRate, resolved, breached, overdue, byPriority: [{ priority, targetHours,
 * resolved, respectedRate }] } ; respectedRate (%) vaut null sans ticket résolu sur la période.
 */
function slaSummary(groups, overdue) {
  const resolved = groups.reduce((n, g) => n + g.resolved, 0);
  const breached = groups.reduce((n, g) => n + g.breached, 0);
  const rate = (r, b) => (r ? Math.round(((r - b) / r) * 100) : null);
  return {
    respectedRate: rate(resolved, breached),
    resolved,
    breached,
    overdue,
    byPriority: Object.entries(SLA_TARGET_HOURS) // critique d'abord
      .map(([priority, targetHours]) => {
        const g = groups.find((x) => x._id === priority) ?? { resolved: 0, breached: 0 };
        return {
          priority,
          targetHours,
          resolved: g.resolved,
          respectedRate: rate(g.resolved, g.breached),
        };
      }),
  };
}

/**
 * US19 — { average, count, satisfiedRate, distribution: { 1..5 } } ; average et satisfiedRate
 * (part des notes 4 et 5, en %) valent null sans aucune note.
 */
function satisfactionSummary(groups) {
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const g of groups) distribution[g._id] = g.count;
  const count = groups.reduce((n, g) => n + g.count, 0);
  const sum = groups.reduce((n, g) => n + g._id * g.count, 0);
  return {
    average: count ? round(sum / count) : null,
    count,
    satisfiedRate: count ? Math.round(((distribution[4] + distribution[5]) / count) * 100) : null,
    distribution,
  };
}

function round(value) {
  return value == null ? null : Math.round(value * 10) / 10;
}

function omitId(group) {
  const copy = { ...group };
  delete copy._id;
  return copy;
}
