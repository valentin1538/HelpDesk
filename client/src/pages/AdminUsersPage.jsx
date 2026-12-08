import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Search,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { listUsers, updateUser } from '../api/users.js';
import Avatar from '../components/ui/Avatar.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { ROLE_LABELS } from '../constants/labels.js';
import { useAuth } from '../hooks/useAuth.js';
import { fullName } from '../utils/format.js';

const formatDate = (value) => new Date(value).toLocaleDateString('fr-FR', { dateStyle: 'medium' });

const ROLES = ['user', 'technician', 'admin'];

// US14 — Gestion des utilisateurs (administrateur)
export default function AdminUsersPage() {
  const { user: me } = useAuth();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ q: '', role: '', status: '', page: 1 });
  const [data, setData] = useState(null); // { users, pagination }
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(null); // id du compte en cours de modification
  const [rowError, setRowError] = useState(null); // { id, message }

  // La recherche part 300 ms après la dernière frappe (évite une requête par lettre)
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) =>
        current.q === search ? current : { ...current, q: search, page: 1 },
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    listUsers(filters)
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setError(null);
      })
      .catch((err) => !cancelled && setError(err));
    return () => {
      cancelled = true;
    };
  }, [filters]);

  const setFilter = (name) => (event) =>
    setFilters((current) => ({ ...current, [name]: event.target.value, page: 1 }));

  async function change(target, changes) {
    setPending(target._id);
    setRowError(null);
    try {
      const updated = await updateUser(target._id, changes);
      setData((current) => ({
        ...current,
        users: current.users.map((u) => (u._id === updated._id ? updated : u)),
      }));
    } catch (err) {
      setRowError({ id: target._id, message: err.message });
    } finally {
      setPending(null);
    }
  }

  const pagination = data?.pagination;

  return (
    <>
      <PageHeader
        title="Utilisateurs"
        description="Rôles et accès des comptes. Un compte est désactivé, jamais supprimé : ses tickets et messages restent consultables."
      />

      <Card>
        <div className="users-toolbar">
          <label className="users-search">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Rechercher</span>
            <input
              className="input"
              type="search"
              placeholder="Rechercher un nom ou un email…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label>
            <span className="sr-only">Rôle</span>
            <select className="input" value={filters.role} onChange={setFilter('role')}>
              <option value="">Tous les rôles</option>
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">État</span>
            <select className="input" value={filters.status} onChange={setFilter('status')}>
              <option value="">Tous les états</option>
              <option value="active">Actifs</option>
              <option value="inactive">Désactivés</option>
            </select>
          </label>
        </div>

        {error && (
          <p className="alert" role="alert">
            <CircleAlert size={16} aria-hidden="true" />
            {error.message}
          </p>
        )}

        {!data ? (
          <div className="users-skeleton" aria-busy="true" aria-label="Chargement des comptes">
            {[1, 2, 3].map((n) => (
              <div key={n} className="skeleton" style={{ height: 52 }} />
            ))}
          </div>
        ) : data.users.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Aucun compte trouvé"
            description="Modifiez la recherche ou les filtres."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Utilisateur</th>
                  <th scope="col">Service</th>
                  <th scope="col">Rôle</th>
                  <th scope="col">État</th>
                  <th scope="col">Créé le</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => {
                  const isMe = u._id === me._id;
                  const busy = pending === u._id;
                  return (
                    <tr key={u._id} className={u.isActive ? '' : 'is-inactive'}>
                      <td>
                        <span className="person">
                          <Avatar firstName={u.firstName} lastName={u.lastName} size={32} />
                          <span>
                            {fullName(u)}
                            {isMe && <Badge tone="accent">Vous</Badge>}
                            <span className="person-role">{u.email}</span>
                          </span>
                        </span>
                        {rowError?.id === u._id && (
                          <span className="field-error" role="alert">
                            <CircleAlert size={14} aria-hidden="true" />
                            {rowError.message}
                          </span>
                        )}
                      </td>
                      <td>{u.department || <span className="text-secondary">—</span>}</td>
                      <td>
                        <select
                          className="input input-compact"
                          aria-label={`Rôle de ${fullName(u)}`}
                          value={u.role}
                          disabled={isMe || busy}
                          title={isMe ? 'Vous ne pouvez pas modifier votre propre rôle' : undefined}
                          onChange={(event) => change(u, { role: event.target.value })}
                        >
                          {ROLES.map((role) => (
                            <option key={role} value={role}>
                              {ROLE_LABELS[role]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <Badge tone={u.isActive ? 'status-resolved' : 'neutral'} dot>
                          {u.isActive ? 'Actif' : 'Désactivé'}
                        </Badge>
                      </td>
                      <td className="cell-nowrap">{formatDate(u.createdAt)}</td>
                      <td className="cell-actions">
                        {!isMe && (
                          <Button
                            variant={u.isActive ? 'ghost' : 'secondary'}
                            size="sm"
                            icon={u.isActive ? UserX : UserCheck}
                            loading={busy}
                            disabled={pending !== null}
                            onClick={() => change(u, { isActive: !u.isActive })}
                          >
                            {u.isActive ? 'Désactiver' : 'Réactiver'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pagination && pagination.totalPages > 1 && (
          <nav className="pagination" aria-label="Pagination">
            <Button
              variant="ghost"
              size="sm"
              icon={ChevronLeft}
              disabled={pagination.page <= 1}
              onClick={() => setFilters((c) => ({ ...c, page: c.page - 1 }))}
            >
              Précédent
            </Button>
            <span className="text-secondary">
              Page {pagination.page} sur {pagination.totalPages} · {pagination.total} comptes
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setFilters((c) => ({ ...c, page: c.page + 1 }))}
            >
              Suivant
              <ChevronRight size={16} aria-hidden="true" />
            </Button>
          </nav>
        )}
      </Card>
    </>
  );
}
