import { CircleAlert, SearchX } from 'lucide-react';
import Button from '../ui/Button.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import TicketTable from './TicketTable.jsx';

/** Contenu de la liste : erreur, chargement, vide ou tableau. */
export default function TicketListBody({
  data,
  error,
  loading,
  hasFilters,
  clearFilters,
  ...tableProps
}) {
  if (error) {
    return (
      <p className="alert" role="alert">
        <CircleAlert size={16} aria-hidden="true" />
        {error.message}
      </p>
    );
  }
  if (!data) {
    return (
      <div className="list-skeleton" aria-busy="true" aria-label="Chargement des tickets">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="skeleton" style={{ height: 48 }} />
        ))}
      </div>
    );
  }
  if (data.tickets.length === 0) {
    return (
      <EmptyState
        icon={SearchX}
        title="Aucun ticket ici"
        description={
          hasFilters
            ? 'Aucun ticket ne correspond à ces filtres.'
            : 'Aucun ticket avec ce statut pour le moment.'
        }
        action={
          hasFilters && (
            <Button variant="secondary" onClick={clearFilters}>
              Effacer les filtres
            </Button>
          )
        }
      />
    );
  }
  return <TicketTable tickets={data.tickets} busy={loading} {...tableProps} />;
}
