import { useCallback, useEffect, useState } from 'react';
import { CircleAlert, Search, UserCheck, UserX, Users } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { listUsers, updateUser } from '../api/users.js';
import PromoteAdminDialog from '../components/users/PromoteAdminDialog.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import Pagination from '../components/ui/Pagination.jsx';
import { ROLE_LABELS } from '../constants/labels.js';
import { useAuth } from '../hooks/useAuth.js';
import { fullName } from '../utils/format.js';

const formatDate = (value) => new Date(value).toLocaleDateString('fr-FR', { dateStyle: 'medium' });

const ROLES = ['user', 'technician', 'admin'];

// US14 — Gestion des utilisateurs (administrateur)
export default function AdminUsersPage() {
  const { user: me } = useAuth();
  // Filtres dans l'URL, comme les autres listes : la vue survit au rechargement et au retour arrière
  const [params, setParams] = useSearchParams();
  const filters = {
    q: params.get('q') ?? '',
    role: params.get('role') ?? '',
    status: params.get('status') ?? '',
    page: Number.parseInt(params.get('page'), 10) || 1,
  };
  const query = JSON.stringify(filters);
  const updateFilters = useCallback(
    (changes) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (!('page' in changes)) next.delete('page'); // un nouveau filtre ramène à la page 1
          for (const [key, value] of Object.entries(changes)) {
            if (value === '' || (key === 'page' && value <= 1)) next.delete(key);
            else next.set(key, String(value));
          }
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  const [search, setSearch] = useState(filters.q);
  // Si l'URL change d'ailleurs (retour arrière), le champ de recherche suit
  const [syncedQ, setSyncedQ] = useState(filters.q);
  if (syncedQ !== filters.q) {
    setSyncedQ(filters.q);
    setSearch(filters.q);
  }
  const [data, setData] = useState(null); // { users, pagination }
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(null); // id du compte en cours de modification
  const [rowError, setRowError] = useState(null); // { id, message }

  // La recherche part 300 ms après la dernière frappe (évite une requête par lettre)
  useEffect(() => {
    if (search === filters.q) return undefined;
    const timer = setTimeout(() => updateFilters({ q: search }), 300);
    return () => clearTimeout(timer);
  }, [search, filters.q, updateFilters]);

  useEffect(() => {
    let cancelled = false;
    listUsers(JSON.parse(query))
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setError(null);
      })
      .catch((err) => !cancelled && setError(err));
    return () => {
      cancelled = true;
    };
  }, [query]);

  const setFilter = (name) => (event) => updateFilters({ [name]: event.target.value });

  // Promotion en administrateur : confirmée par le mot de passe de l'admin (PromoteAdminDialog)
  const [promoting, setPromoting] = useState(null);

  async function confirmPromotion(currentPassword) {
    const updated = await updateUser(promoting._id, { role: 'admin', currentPassword });
    setData((current) => ({
      ...current,
      users: current.users.map((u) => (u._id === updated._id ? updated : u)),
    }));
    setPromoting(null);
  }

  async function change(target, changes) {
    if (changes.role === 'admin') {
      setPromoting(target);
      return;
    }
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

  return (
    <>
      <PromoteAdminDialog
        target={promoting}
        onConfirm={confirmPromotion}
        onCancel={() => setPromoting(null)}
      />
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
                  <th scope="col">Rôle</th>
                  <th scope="col">État</th>
                  <th scope="col" className="col-wide">
                    Créé le
                  </th>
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
                            <span className="person-role">
                              {u.email}
                              {u.department && ` · ${u.department}`}
                            </span>
                          </span>
                        </span>
                        {rowError?.id === u._id && (
                          <span className="field-error" role="alert">
                            <CircleAlert size={14} aria-hidden="true" />
                            {rowError.message}
                          </span>
                        )}
                      </td>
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
                      <td className="cell-nowrap col-wide">{formatDate(u.createdAt)}</td>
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

        <Pagination
          pagination={data?.pagination}
          noun="comptes"
          onChange={(page) => updateFilters({ page })}
        />
      </Card>
    </>
  );
}
