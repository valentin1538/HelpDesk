import { ChevronLeft, ChevronRight } from 'lucide-react';
import Button from './Button.jsx';

/**
 * Pagination « Précédent / Suivant » d'une liste.
 *   pagination : { page, totalPages, total } renvoyé par l'API
 *   noun       : mot affiché après le total (« tickets »)
 */
export default function Pagination({ pagination, noun, onChange }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages, total } = pagination;
  return (
    <nav className="list-pagination" aria-label="Pagination">
      <Button
        variant="ghost"
        size="sm"
        icon={ChevronLeft}
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        Précédent
      </Button>
      <span className="list-pagination-info">
        Page {page} sur {totalPages} · {total} {noun}
      </span>
      <Button
        variant="ghost"
        size="sm"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        Suivant
        <ChevronRight size={16} aria-hidden="true" />
      </Button>
    </nav>
  );
}
