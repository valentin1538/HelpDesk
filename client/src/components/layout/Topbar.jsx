import { LogIn, Menu, Plus, Search } from 'lucide-react';
import { Link } from 'react-router';
import { useAuth } from '../../hooks/useAuth.js';
import Logo from '../brand/Logo.jsx';
import Button from '../ui/Button.jsx';
import NotificationBell from './NotificationBell.jsx';

// ⌘ sur Mac, Ctrl ailleurs : le raccourci affiché correspond au clavier de l'utilisateur
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** Barre supérieure : menu (mobile), recherche / commandes (Ctrl/⌘ + K), notifications, « Créer ». */
export default function Topbar({ onOpenMenu, menuOpen, onOpenPalette }) {
  const { status } = useAuth();

  return (
    <header className="topbar">
      <Button
        variant="ghost"
        iconOnly
        icon={Menu}
        className="topbar-menu"
        onClick={onOpenMenu}
        aria-label="Ouvrir le menu"
        aria-controls="sidebar"
        aria-expanded={menuOpen}
      />
      <Link to="/" className="topbar-brand" aria-label="Opale — accueil">
        <Logo size={28} />
      </Link>

      {status === 'authenticated' && (
        <button
          type="button"
          className="topbar-search"
          onClick={onOpenPalette}
          aria-keyshortcuts={IS_MAC ? 'Meta+K' : 'Control+K'}
        >
          <Search size={16} aria-hidden="true" />
          <span>Rechercher un ticket, une page…</span>
          <kbd>{IS_MAC ? '⌘ K' : 'Ctrl K'}</kbd>
        </button>
      )}

      <div className="topbar-actions">
        {status === 'anonymous' ? (
          <Button as={Link} to="/login" variant="secondary" size="sm" icon={LogIn}>
            Se connecter
          </Button>
        ) : (
          <>
            {status === 'authenticated' && <NotificationBell />}
            <Button as={Link} to="/tickets/new" size="sm" icon={Plus}>
              Créer un ticket
            </Button>
          </>
        )}
      </div>
    </header>
  );
}
