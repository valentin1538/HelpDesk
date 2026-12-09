import { useEffect, useState } from 'react';
import { Outlet, useNavigate } from 'react-router';
import SavedViewsProvider from '../context/SavedViewsProvider.jsx';
import { useAuth } from '../hooks/useAuth.js';
import IncidentBanner from './incidents/IncidentBanner.jsx';
import CommandPalette from './layout/CommandPalette.jsx';
import LiveTicketAlerts from './layout/LiveTicketAlerts.jsx';
import Sidebar from './layout/Sidebar.jsx';
import Topbar from './layout/Topbar.jsx';

/**
 * Coque de l'application (inspirée de Jira) : barre latérale + barre supérieure + contenu.
 * Sous 900 px, la barre latérale devient un tiroir ouvert par le bouton menu.
 */
export default function Layout() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Palette de commandes : Ctrl/⌘ + K (ou + J), depuis n'importe quelle page
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && ['k', 'j'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Le tiroir se referme au clic sur un lien (Sidebar → onClose), sur le fond, ou avec Échap
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <SavedViewsProvider>
      <div className="app-shell">
        <a className="skip-link" href="#contenu">
          Aller au contenu
        </a>
        <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} onLogout={handleLogout} />
        <div
          className="sidebar-overlay"
          data-open={menuOpen}
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />

        <LiveTicketAlerts />
        {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
        <div className="main-area">
          <Topbar
            menuOpen={menuOpen}
            onOpenMenu={() => setMenuOpen(true)}
            onOpenPalette={() => setPaletteOpen(true)}
          />
          <main id="contenu" className="content" tabIndex={-1}>
            <IncidentBanner />
            <Outlet />
          </main>
        </div>
      </div>
    </SavedViewsProvider>
  );
}
