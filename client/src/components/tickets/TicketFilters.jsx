import { Search, X } from 'lucide-react';
import { CATEGORY_LABELS, PRIORITY_LABELS } from '../../constants/labels.js';
import { fullName } from '../../utils/format.js';
import Button from '../ui/Button.jsx';
import SaveViewButton from './SaveViewButton.jsx';

const ASSIGNEE_OPTIONS = [
  { value: '', label: 'Tous les assignés' },
  { value: 'me', label: 'Assignés à moi' },
  { value: 'none', label: 'Non assignés' },
];

/**
 * Barre de filtres d'une liste de tickets : recherche (référence ou titre), catégorie, priorité,
 * et assigné pour la file du support (`showAssignee`), avec chaque membre de l'équipe (`staff`, US11).
 * `list` : objet renvoyé par useTicketList.
 */
export default function TicketFilters({ list, showAssignee = false, staff = [] }) {
  const { filters, search, setSearch, update, hasFilters, clearFilters } = list;
  const select = (name) => (event) => update({ [name]: event.target.value });

  return (
    <div className="list-toolbar">
      <label className="list-search">
        <Search size={16} aria-hidden="true" />
        <span className="sr-only">Rechercher</span>
        <input
          className="input"
          type="search"
          placeholder="Référence (HD-0042) ou mots-clés…"
          title="Recherche dans la référence, le titre et la description (tous les mots)"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      <label>
        <span className="sr-only">Catégorie</span>
        <select
          className="input list-select"
          value={filters.category}
          onChange={select('category')}
        >
          <option value="">Toutes les catégories</option>
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="sr-only">Priorité</span>
        <select
          className="input list-select"
          value={filters.priority}
          onChange={select('priority')}
        >
          <option value="">Toutes les priorités</option>
          {Object.entries(PRIORITY_LABELS)
            .reverse()
            .map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
        </select>
      </label>
      {showAssignee && (
        <label>
          <span className="sr-only">Assigné à</span>
          <select
            className="input list-select"
            value={filters.assignee}
            onChange={select('assignee')}
          >
            {ASSIGNEE_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
            {staff.length > 0 && (
              <optgroup label="Équipe support">
                {staff.map((member) => (
                  <option key={member._id} value={member._id}>
                    {fullName(member)}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
      )}
      {hasFilters && (
        <Button variant="ghost" size="sm" icon={X} onClick={clearFilters}>
          Effacer les filtres
        </Button>
      )}
      <SaveViewButton />
    </div>
  );
}
