import { useState } from 'react';
import { AlarmClock, CircleAlert, CircleCheckBig, Play, UserRound, UserRoundX } from 'lucide-react';
import { Link } from 'react-router';
import { changeStatus } from '../api/tickets.js';
import MassIncidentsPanel from '../components/incidents/MassIncidentsPanel.jsx';
import StatusTabs from '../components/tickets/StatusTabs.jsx';
import TicketFilters from '../components/tickets/TicketFilters.jsx';
import TicketListBody from '../components/tickets/TicketListBody.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import Pagination from '../components/ui/Pagination.jsx';
import { useStaff } from '../hooks/useStaff.js';
import { useTicketList } from '../hooks/useTicketList.js';

const ACTIVE = ['open', 'in_progress', 'waiting_user'];

const TABS = [
  { key: 'active', label: 'À traiter', statuses: ACTIVE },
  { key: 'open', label: 'Ouverts', statuses: ['open'] },
  { key: 'in_progress', label: 'En cours', statuses: ['in_progress'] },
  { key: 'waiting_user', label: 'En attente', statuses: ['waiting_user'] },
  { key: 'resolved', label: 'Résolus', statuses: ['resolved'] },
  { key: 'closed', label: 'Fermés', statuses: ['closed'] },
  { key: 'all', label: 'Tous' },
];

// Tri par urgence (priorité décroissante) puis ancienneté : les urgences d'abord
const BASE = { sort: 'urgency' };

// US04 — File des tickets du support
export default function TechQueuePage() {
  const list = useTicketList({ tabs: TABS, defaultTab: 'active', base: BASE });
  const { data, error, loading, tab, tabCounts, filters, hasFilters, update, clearFilters } = list;
  const counts = data?.counts;
  const [staff] = useStaff(); // filtre « assigné à » un membre précis (US11)

  const [pending, setPending] = useState(null); // id du ticket en cours de prise en charge
  const [notice, setNotice] = useState(null); // { tone: 'success' | 'error', text, ticket? }

  async function takeCharge(ticket) {
    setPending(ticket._id);
    setNotice(null);
    try {
      await changeStatus(ticket._id, 'in_progress'); // RG4 : le ticket m'est assigné s'il était libre
      setNotice({ tone: 'success', text: `${ticket.reference} pris en charge.`, ticket });
    } catch (err) {
      setNotice({ tone: 'error', text: `${ticket.reference} : ${err.message}` });
    } finally {
      setPending(null);
      list.reload();
    }
  }

  // « Prendre en charge » depuis la liste : ticket ouvert et libre (RG4 : il sera assigné à l'agent)
  const canTake = (ticket) => ticket.status === 'open' && !ticket.assignedTo;

  // Raccourcis « Non assignés » / « Mes tickets » : tickets à traiter, filtrés par assigné
  const shortcut = (assignee) => update({ tab: 'active', assignee, sla: '' });
  const isShortcut = (assignee) =>
    tab === 'active' && filters.assignee === assignee && !filters.sla;
  // US18 — raccourci « En retard » : tickets à traiter dont l'échéance est dépassée
  const isOverdue = tab === 'active' && filters.sla === 'overdue';

  return (
    <>
      <PageHeader
        title="File du support"
        description="Tous les tickets, triés par urgence puis par ancienneté."
      />

      <MassIncidentsPanel />

      <div className="queue-counters">
        <button
          type="button"
          className="queue-counter"
          aria-pressed={isShortcut('none')}
          onClick={() => shortcut(isShortcut('none') ? '' : 'none')}
        >
          <UserRoundX size={18} aria-hidden="true" />
          <span className="queue-counter-label">Non assignés</span>
          <span className="queue-counter-value">{counts?.unassigned ?? '–'}</span>
        </button>
        <button
          type="button"
          className="queue-counter"
          aria-pressed={isShortcut('me')}
          onClick={() => shortcut(isShortcut('me') ? '' : 'me')}
        >
          <UserRound size={18} aria-hidden="true" />
          <span className="queue-counter-label">Mes tickets</span>
          <span className="queue-counter-value">{counts?.mine ?? '–'}</span>
        </button>
        <button
          type="button"
          className={`queue-counter${counts?.overdue ? ' queue-counter-alert' : ''}`}
          aria-pressed={isOverdue}
          onClick={() => update({ tab: 'active', assignee: '', sla: isOverdue ? '' : 'overdue' })}
        >
          <AlarmClock size={18} aria-hidden="true" />
          <span className="queue-counter-label">En retard</span>
          <span className="queue-counter-value">{counts?.overdue ?? '–'}</span>
        </button>
      </div>

      <Card>
        <StatusTabs
          tabs={TABS}
          value={tab}
          counts={tabCounts}
          onChange={(key) => update({ tab: key })}
        />
        <TicketFilters list={list} showAssignee staff={staff} />

        {notice && (
          <p
            className={notice.tone === 'success' ? 'list-notice' : 'alert'}
            role={notice.tone === 'success' ? 'status' : 'alert'}
          >
            {notice.tone === 'success' ? (
              <CircleCheckBig size={16} aria-hidden="true" />
            ) : (
              <CircleAlert size={16} aria-hidden="true" />
            )}
            {notice.text}
            {notice.ticket && <Link to={`/tickets/${notice.ticket._id}`}>Ouvrir le ticket</Link>}
          </p>
        )}

        <TicketListBody
          data={data}
          error={error}
          loading={loading}
          hasFilters={hasFilters}
          clearFilters={clearFilters}
          showRequester
          showAssignee
          assigneeAction={(ticket) =>
            canTake(ticket) && (
              <Button
                size="sm"
                variant="secondary"
                icon={Play}
                loading={pending === ticket._id}
                disabled={pending !== null}
                onClick={() => takeCharge(ticket)}
              >
                Prendre en charge
              </Button>
            )
          }
        />
        <Pagination
          pagination={data?.pagination}
          noun="tickets"
          onChange={(page) => update({ page })}
        />
      </Card>
    </>
  );
}
