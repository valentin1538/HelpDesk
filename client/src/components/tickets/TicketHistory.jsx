import { ArrowRight } from 'lucide-react';
import { formatDateTime, formatRelative, fullName } from '../../utils/format.js';
import Avatar from '../ui/Avatar.jsx';
import PriorityBadge from './PriorityBadge.jsx';
import StatusBadge from './StatusBadge.jsx';

/** Phrase lisible pour une entrée d'historique (RG5). */
function describe(entry, people) {
  const by = fullName(entry.by);
  const person = (id) => fullName(people[id]);
  switch (entry.action) {
    case 'created':
      return <>{by} a déclaré l’incident</>;
    case 'status_changed':
      return (
        <>
          {by} a changé le statut
          <span className="history-change">
            <StatusBadge status={entry.from} />
            <ArrowRight size={14} aria-label="vers" />
            <StatusBadge status={entry.to} />
          </span>
        </>
      );
    case 'priority_changed':
      return (
        <>
          {by} a changé la priorité
          <span className="history-change">
            <PriorityBadge priority={entry.from} />
            <ArrowRight size={14} aria-label="vers" />
            <PriorityBadge priority={entry.to} />
          </span>
        </>
      );
    case 'assigned':
      if (!entry.to) return <>{by} a retiré l’assignation</>;
      if (entry.to === entry.by?._id) return <>{by} a pris en charge le ticket</>;
      return (
        <>
          {by} a assigné le ticket à <strong>{person(entry.to)}</strong>
        </>
      );
    case 'incident_declared': // US22
      return <>{by} a annoncé un incident en cours à tous les utilisateurs</>;
    case 'incident_ended':
      return <>{by} a mis fin à l’annonce de l’incident</>;
    case 'attachment_added': // US17
      return (
        <>
          {by} a joint <strong>{entry.to}</strong>
        </>
      );
    case 'attachment_removed':
      return (
        <>
          {by} a retiré <strong>{entry.from}</strong>
        </>
      );
    case 'satisfaction_rated': // US19
      return (
        <>
          {by} a noté la résolution <strong>{entry.to}/5</strong>
        </>
      );
    default:
      return <>{by}</>;
  }
}

/** Historique du ticket (frise chronologique). */
export default function TicketHistory({ history, people }) {
  return (
    <ol className="history">
      {history.map((entry, index) => (
        <li key={`${entry.at}-${index}`} className="history-item">
          <Avatar firstName={entry.by?.firstName} lastName={entry.by?.lastName} size={28} />
          <div className="history-content">
            <p className="history-text">{describe(entry, people)}</p>
            {entry.note && <blockquote className="history-note">{entry.note}</blockquote>}
            <time className="history-time" dateTime={entry.at} title={formatDateTime(entry.at)}>
              {formatRelative(entry.at)}
            </time>
          </div>
        </li>
      ))}
    </ol>
  );
}
