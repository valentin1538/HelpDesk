import { SLA_AT_RISK_RATIO, SLA_PAUSED_STATUSES, SLA_TARGET_HOURS } from './constants.js';

const HOUR = 3600 * 1000;

/**
 * US18 — Délai cible (SLA) d'un ticket, recalculé à chaque enregistrement à partir de l'historique.
 *
 * Le délai court depuis la création. Il est SUSPENDU tant que le ticket attend le demandeur
 * (« En attente ») ou est résolu : seul le temps où le support a la main compte. L'échéance est donc
 * décalée de la durée de ces pauses ; un changement de priorité applique la nouvelle cible.
 *
 * Champs stockés (requêtables, indexés) :
 *   targetHours  cible de la priorité courante
 *   dueAt        échéance = création + cible + pauses terminées
 *   pausedMs     durée cumulée des pauses terminées
 *   pausedSince  début de la pause en cours (null si le chrono tourne)
 *   breached     ticket résolu : résolu après l'échéance ? (null tant que non résolu)
 */
export function computeSla(ticket) {
  const targetHours = SLA_TARGET_HOURS[ticket.priority];
  const start = new Date(ticket.createdAt ?? ticket.history[0]?.at ?? Date.now());
  const changes = ticket.history
    .filter((entry) => entry.action === 'created' || entry.action === 'status_changed')
    .sort((a, b) => new Date(a.at) - new Date(b.at));

  let pausedMs = 0;
  let pausedSince = null;
  for (const entry of changes) {
    const at = new Date(entry.at);
    const paused = SLA_PAUSED_STATUSES.includes(entry.to);
    if (paused && !pausedSince) pausedSince = at;
    else if (!paused && pausedSince) {
      pausedMs += at - pausedSince;
      pausedSince = null;
    }
  }
  const dueAt = new Date(start.getTime() + targetHours * HOUR + pausedMs);
  const breached = ticket.resolvedAt ? new Date(ticket.resolvedAt) > dueAt : null;
  return { targetHours, dueAt, pausedMs, pausedSince, breached };
}

/**
 * État affiché (calculé à la lecture, car il dépend de l'heure) :
 *   met / breached   ticket résolu ou fermé, dans les délais ou non
 *   paused           en attente du demandeur : remainingMs figé
 *   overdue          échéance dépassée (remainingMs < 0)
 *   at_risk          moins de 25 % de la cible restante
 *   on_track         dans les temps
 */
export function slaState(ticket, now = Date.now()) {
  const sla = ticket.sla;
  if (!sla?.dueAt) return null;
  const due = new Date(sla.dueAt).getTime();
  if (['resolved', 'closed'].includes(ticket.status)) {
    return { state: sla.breached ? 'breached' : 'met', remainingMs: null };
  }
  if (sla.pausedSince) {
    return { state: 'paused', remainingMs: due - new Date(sla.pausedSince).getTime() };
  }
  const remainingMs = due - now;
  if (remainingMs < 0) return { state: 'overdue', remainingMs };
  if (remainingMs < sla.targetHours * HOUR * SLA_AT_RISK_RATIO) {
    return { state: 'at_risk', remainingMs };
  }
  return { state: 'on_track', remainingMs };
}
