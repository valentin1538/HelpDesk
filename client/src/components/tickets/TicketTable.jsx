import { Paperclip, Users } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../../hooks/useAuth.js';
import { CATEGORY_LABELS } from '../../constants/labels.js';
import { formatDateTime, formatRelative, fullName } from '../../utils/format.js';
import Avatar from '../ui/Avatar.jsx';
import PriorityBadge from './PriorityBadge.jsx';
import SlaBadge from './SlaBadge.jsx';
import StatusBadge from './StatusBadge.jsx';

/**
 * Tableau de tickets (US03 « Mes tickets », US04 « File du support »).
 * Toute la ligne ouvre le détail ; le titre est aussi un vrai lien (clavier, clic molette).
 * La référence HD-XXXX est affichée au-dessus du titre (une colonne de moins, tableau lisible sans défilement).
 * Largeur réduite : les colonnes secondaires (catégorie, date, demandeur, priorité, assigné) se replient
 * dans une ligne sous le titre, selon la largeur DU TABLEAU (container queries, cf. lists.css) — tout le
 * contenu reste visible sans défilement horizontal, quelle que soit la largeur de la barre latérale.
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
            {showRequester && (
              <th scope="col" className="col-requester">
                Demandeur
              </th>
            )}
            <th scope="col" className="col-category">
              Catégorie
            </th>
            <th scope="col" className="col-priority">
              Priorité
            </th>
            <th scope="col">Statut</th>
            {showAssignee && (
              <th scope="col" className="col-assignee">
                Assigné à
              </th>
            )}
            <th scope="col" className="col-created">
              Créé
            </th>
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
                  {/* US17 — captures jointes */}
                  {ticket.attachments?.length > 0 && (
                    <span
                      className="list-attachments"
                      title={`${ticket.attachments.length} pièce${ticket.attachments.length > 1 ? 's' : ''} jointe${ticket.attachments.length > 1 ? 's' : ''}`}
                    >
                      <Paperclip size={12} aria-hidden="true" />
                      {ticket.attachments.length}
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
                {/* US20 — mot trouvé dans la description : extrait affiché sous le titre */}
                {ticket.excerpt && <span className="list-cell-excerpt">{ticket.excerpt}</span>}
                {/* Colonnes repliées (largeur réduite) : affichées ici, sous le titre */}
                <span className="list-cell-meta">
                  {showRequester && (
                    <span className="meta-requester">{fullName(ticket.createdBy)}</span>
                  )}
                  <span className="meta-category">{CATEGORY_LABELS[ticket.category]}</span>
                  <span className="meta-created" title={formatDateTime(ticket.createdAt)}>
                    {formatRelative(ticket.createdAt)}
                  </span>
                  <span className="meta-priority">
                    <PriorityBadge priority={ticket.priority} />
                    {showAssignee && <SlaBadge ticket={ticket} compact />}
                  </span>
                  {showAssignee && (
                    <span className="meta-assignee">
                      <Assignee ticket={ticket} action={assigneeAction?.(ticket)} compact />
                    </span>
                  )}
                </span>
              </td>
              {showRequester && (
                <td className="list-nowrap col-requester">
                  <Person person={ticket.createdBy} />
                </td>
              )}
              <td className="col-category">{CATEGORY_LABELS[ticket.category]}</td>
              <td className="list-nowrap col-priority">
                <PriorityBadge priority={ticket.priority} />
                {/* US18 — en retard / à risque (vue du support) */}
                {showAssignee && <SlaBadge ticket={ticket} compact />}
              </td>
              <td className="list-nowrap">
                <StatusBadge status={ticket.status} />
              </td>
              {showAssignee && (
                <td className="list-nowrap col-assignee">
                  <Assignee ticket={ticket} action={assigneeAction?.(ticket)} />
                </td>
              )}
              <td
                className="list-nowrap list-muted col-created"
                title={formatDateTime(ticket.createdAt)}
              >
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

function Assignee({ ticket, action, compact = false }) {
  if (ticket.assignedTo) {
    return compact ? <>→ {fullName(ticket.assignedTo)}</> : <Person person={ticket.assignedTo} />;
  }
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
