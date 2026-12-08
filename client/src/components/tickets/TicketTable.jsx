import { Users } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../../hooks/useAuth.js';
import { CATEGORY_LABELS } from '../../constants/labels.js';
import { formatDateTime, formatRelative, fullName } from '../../utils/format.js';
import Avatar from '../ui/Avatar.jsx';
import PriorityBadge from './PriorityBadge.jsx';
import StatusBadge from './StatusBadge.jsx';

/**
 * Tableau de tickets (US03 « Mes tickets », US04 « File du support »).
 * Toute la ligne ouvre le détail ; le titre est aussi un vrai lien (clavier, clic molette).
 * La référence HD-XXXX est affichée au-dessus du titre (une colonne de moins, tableau lisible sans défilement).
 *   showRequester / showAssignee : colonnes propres à la file du support
 *   assigneeAction(ticket)       : action affichée à la place de « Non assigné » (ex. « Prendre en charge »)
 */
export default function TicketTable({
  tickets,
  showRequester = false,
  showAssignee = false,
  assigneeAction,
  busy = false,
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  // La page détail saura revenir à CETTE liste, filtres compris (fil d'Ariane)
  const location = useLocation();
  const from = { from: location.pathname + location.search };

  return (
    <div className="list-table-wrap" aria-busy={busy || undefined}>
      <table className="list-table">
        <thead>
          <tr>
            <th scope="col">Ticket</th>
            {showRequester && <th scope="col">Demandeur</th>}
            <th scope="col">Catégorie</th>
            <th scope="col">Priorité</th>
            <th scope="col">Statut</th>
            {showAssignee && <th scope="col">Assigné à</th>}
            <th scope="col">Créé</th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((ticket) => (
            <tr
              key={ticket._id}
              onClick={() => navigate(`/tickets/${ticket._id}`, { state: from })}
            >
              <td className="list-cell-title">
                <span className="ticket-key">
                  {ticket.reference}
                  {/* US22 — incident partagé : signalements, ou ticket suivi par rattachement */}
                  {ticket.impactCount > 0 && (
                    <span
                      className="list-reports"
                      title={`${ticket.impactCount + 1} personnes concernées`}
                    >
                      <Users size={12} aria-hidden="true" />
                      {ticket.impactCount + 1}
                    </span>
                  )}
                  {ticket.createdBy?._id && ticket.createdBy._id !== user._id && !showRequester && (
                    <span className="list-follow">Rattaché</span>
                  )}
                </span>
                <Link
                  to={`/tickets/${ticket._id}`}
                  state={from}
                  onClick={(event) => event.stopPropagation()}
                >
                  {ticket.title}
                </Link>
              </td>
              {showRequester && (
                <td className="list-nowrap">
                  <Person person={ticket.createdBy} />
                </td>
              )}
              <td>{CATEGORY_LABELS[ticket.category]}</td>
              <td className="list-nowrap">
                <PriorityBadge priority={ticket.priority} />
              </td>
              <td className="list-nowrap">
                <StatusBadge status={ticket.status} />
              </td>
              {showAssignee && (
                <td className="list-nowrap">
                  <Assignee ticket={ticket} action={assigneeAction?.(ticket)} />
                </td>
              )}
              <td className="list-nowrap list-muted" title={formatDateTime(ticket.createdAt)}>
                {formatRelative(ticket.createdAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Person({ person }) {
  return (
    <span className="person">
      <Avatar firstName={person.firstName} lastName={person.lastName} size={24} />
      {fullName(person)}
    </span>
  );
}

function Assignee({ ticket, action }) {
  if (ticket.assignedTo) return <Person person={ticket.assignedTo} />;
  if (action) {
    // Le clic sur l'action ne doit pas ouvrir le ticket (clic sur la ligne)
    return (
      <span className="list-assignee-action" onClick={(event) => event.stopPropagation()}>
        {action}
      </span>
    );
  }
  return <span className="list-muted">Non assigné</span>;
}
