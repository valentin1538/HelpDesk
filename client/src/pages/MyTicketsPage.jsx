import { Inbox, Plus } from 'lucide-react';
import { Link } from 'react-router';
import StatusTabs from '../components/tickets/StatusTabs.jsx';
import TicketFilters from '../components/tickets/TicketFilters.jsx';
import TicketListBody from '../components/tickets/TicketListBody.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import Pagination from '../components/ui/Pagination.jsx';
import { useTicketList } from '../hooks/useTicketList.js';

const TABS = [
  { key: 'all', label: 'Tous' },
  { key: 'open', label: 'Ouverts', statuses: ['open'] },
  { key: 'in_progress', label: 'En cours', statuses: ['in_progress'] },
  { key: 'waiting_user', label: 'En attente', statuses: ['waiting_user'] },
  { key: 'resolved', label: 'Résolus', statuses: ['resolved'] },
  { key: 'closed', label: 'Fermés', statuses: ['closed'] },
];

// createdBy=me : pour un technicien ou un admin aussi, « Mes tickets » = les tickets qu'il a déclarés
const BASE = { createdBy: 'me', sort: 'recent' };

// US03 — Voir mes tickets et leur statut
export default function MyTicketsPage() {
  const list = useTicketList({ tabs: TABS, defaultTab: 'all', base: BASE });
  const { data, error, loading, tab, tabCounts, hasFilters, update, clearFilters } = list;
  const hasNoTicket = data && tabCounts.all === 0;

  const newTicket = (
    <Button as={Link} to="/tickets/new" icon={Plus}>
      Nouveau ticket
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Mes tickets"
        description="Suivez l’avancement de vos demandes auprès du support informatique."
        actions={newTicket}
      />
      <Card>
        {hasNoTicket ? (
          <EmptyState
            icon={Inbox}
            title="Aucun ticket pour le moment"
            description="Une imprimante en panne, un accès qui bloque ? Déclarez l’incident : vous suivrez sa prise en charge ici, en temps réel."
            action={
              <Button as={Link} to="/tickets/new" variant="secondary" icon={Plus}>
                Déclarer un incident
              </Button>
            }
          />
        ) : (
          <>
            <StatusTabs
              tabs={TABS}
              value={tab}
              counts={tabCounts}
              onChange={(key) => update({ tab: key })}
            />
            <TicketFilters list={list} />
            <TicketListBody
              data={data}
              error={error}
              loading={loading}
              hasFilters={hasFilters}
              clearFilters={clearFilters}
            />
            <Pagination
              pagination={data?.pagination}
              noun="tickets"
              onChange={(page) => update({ page })}
            />
          </>
        )}
      </Card>
    </>
  );
}
