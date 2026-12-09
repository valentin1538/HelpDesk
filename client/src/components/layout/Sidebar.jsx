import { LogOut, Star, X } from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router';
import { NAV_GROUPS } from '../../constants/navigation.js';
import { ROLE_LABELS } from '../../constants/labels.js';
import { useAuth } from '../../hooks/useAuth.js';
import { canonicalPath, useSavedViews } from '../../hooks/useSavedViews.js';
import Logo from '../brand/Logo.jsx';
import Avatar from '../ui/Avatar.jsx';
import Button from '../ui/Button.jsx';

/** Barre latérale : marque, navigation par groupes, carte de l'utilisateur connecté. */
export default function Sidebar({ open, onClose, onLogout }) {
  // `status` sert à afficher la carte utilisateur (et le bouton de déconnexion) ci-dessous :
  // sans lui, `status` désignerait la globale navigateur window.status ("") → carte jamais affichée.
  const { user, status } = useAuth();
  const { views, remove } = useSavedViews();
  const { pathname, search } = useLocation();
  const current = canonicalPath(pathname, search);
  // Filtres enregistrés, rangés sous la liste qu'ils filtrent (/queue → File du support)
  const viewsOf = (to) => views.filter((v) => v.path.split('?')[0] === to);

  // US09 — n'afficher que les liens autorisés pour le rôle (groupes vides masqués)
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.roles || item.roles.includes(user?.role)),
  })).filter((group) => group.items.length > 0);

  return (
    <aside id="sidebar" className="sidebar" data-open={open} aria-label="Navigation principale">
      <div className="sidebar-brand">
        <Link to="/" aria-label="Opale — accueil">
          <Logo size={34} subtitle="Service desk" />
        </Link>
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          icon={X}
          className="sidebar-close"
          onClick={onClose}
          aria-label="Fermer le menu"
        />
      </div>

      <nav className="sidebar-nav">
        {visibleGroups.map((group) => (
          <div key={group.label}>
            <div className="nav-group-label">{group.label}</div>
            <ul className="nav-list">
              {group.items.map(({ to, label, icon: Icon, end }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    // Actif seulement sans filtre enregistré sélectionné (sinon c'est le favori qui l'est)
                    className={({ isActive }) =>
                      `nav-link${isActive && !viewsOf(to).some((v) => v.path === current) ? ' active' : ''}`
                    }
                    onClick={onClose}
                  >
                    <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
                    {label}
                  </NavLink>
                  {viewsOf(to).length > 0 && (
                    <ul className="nav-sublist" aria-label={`Filtres enregistrés — ${label}`}>
                      {viewsOf(to).map((view) => (
                        <li key={view._id} className="nav-subitem">
                          <Link
                            to={view.path}
                            className={`nav-link nav-sublink${view.path === current ? ' active' : ''}`}
                            aria-current={view.path === current ? 'page' : undefined}
                            onClick={onClose}
                          >
                            <Star size={13} aria-hidden="true" />
                            <span className="nav-sublink-label">{view.name}</span>
                          </Link>
                          <button
                            type="button"
                            className="nav-subitem-remove"
                            onClick={() => remove(view._id)}
                            aria-label={`Supprimer le filtre « ${view.name} »`}
                            title="Supprimer ce filtre"
                          >
                            <X size={13} aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {status === 'authenticated' && (
        <div className="sidebar-footer">
          <Avatar firstName={user.firstName} lastName={user.lastName} size={36} />
          <div className="sidebar-user">
            <span className="sidebar-user-name">
              {user.firstName} {user.lastName}
            </span>
            <span className="sidebar-user-role">{ROLE_LABELS[user.role]}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            icon={LogOut}
            onClick={onLogout}
            aria-label="Se déconnecter"
            title="Se déconnecter"
          />
        </div>
      )}
    </aside>
  );
}
