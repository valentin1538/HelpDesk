import { AlarmClock, CircleCheck, CirclePause, Clock3, TriangleAlert } from 'lucide-react';
import { formatDuration } from '../../utils/format.js';

const HOUR = 3600 * 1000;
const hours = (ms) => formatDuration(Math.abs(ms) / HOUR);

/**
 * US18 — État du délai cible (calculé par le serveur : ticket.slaState).
 * `compact` (listes) : seuls les états qui demandent l'attention (en retard, à risque) sont affichés.
 */
export default function SlaBadge({ ticket, compact = false }) {
  const sla = ticket.slaState;
  if (!sla) return null;
  const { state, remainingMs } = sla;
  if (compact && !['overdue', 'at_risk'].includes(state)) return null;

  const view = {
    overdue: { icon: AlarmClock, text: `En retard de ${hours(remainingMs)}` },
    at_risk: { icon: TriangleAlert, text: `${hours(remainingMs)} restantes` },
    on_track: { icon: Clock3, text: `${hours(remainingMs)} restantes` },
    paused: { icon: CirclePause, text: `En pause · ${hours(remainingMs)} restantes` },
    met: { icon: CircleCheck, text: 'Délai respecté' },
    breached: { icon: AlarmClock, text: 'Délai dépassé' },
  }[state];
  const Icon = view.icon;
  return (
    <span className={`badge sla-badge sla-${state}`}>
      <Icon size={12} aria-hidden="true" />
      {view.text}
    </span>
  );
}
