import { useEffect, useId, useMemo, useState } from 'react';
import { ArrowRight, CornerDownLeft, FileText, Plus, Search, Star } from 'lucide-react';
import { useNavigate } from 'react-router';
import { listTickets } from '../../api/tickets.js';
import { NAV_GROUPS } from '../../constants/navigation.js';
import { STATUS_LABELS } from '../../constants/labels.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useSavedViews } from '../../hooks/useSavedViews.js';

const SEARCH_DELAY = 200;
const MAX_TICKETS = 6;

/** Normalise pour une recherche tolérante (casse, accents). */
const fold = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/**
 * Palette de commandes (Ctrl/⌘ + K) : aller à une page, ouvrir un filtre enregistré, créer un ticket,
 * ou retrouver un ticket par sa référence (HD-0042) ou son titre — dans le périmètre de l'utilisateur
 * (l'API applique RG1 : un collaborateur ne trouve que ses tickets). Clavier : ↑ ↓, Entrée, Échap.
 * Montée seulement quand elle est ouverte : chaque ouverture repart d'un champ vide.
 */
export default function CommandPalette({ onClose }) {
  const { user } = useAuth();
  const { views } = useSavedViews();
  const navigate = useNavigate();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [tickets, setTickets] = useState({ q: '', items: [] });
  const [active, setActive] = useState(0);

  // Commandes fixes (pages autorisées pour le rôle + filtres enregistrés + création)
  const commands = useMemo(() => {
    const pages = NAV_GROUPS.flatMap((g) => g.items)
      .filter((item) => !item.roles || item.roles.includes(user?.role))
      .filter((item) => item.to !== '/tickets/new')
      .map((item) => ({
        id: item.to,
        label: item.label,
        hint: 'Page',
        icon: item.icon,
        to: item.to,
      }));
    return [
      { id: 'new', label: 'Créer un ticket', hint: 'Action', icon: Plus, to: '/tickets/new' },
      ...views.map((v) => ({
        id: v._id,
        label: v.name,
        hint: 'Filtre enregistré',
        icon: Star,
        to: v.path,
      })),
      ...pages,
    ];
  }, [views, user?.role]);

  const q = query.trim();
  const matches = q ? commands.filter((c) => fold(c.label).includes(fold(q))) : commands;
  const ticketItems =
    q && tickets.q === q
      ? tickets.items.map((t) => ({
          id: t._id,
          label: t.title,
          hint: `${t.reference} · ${STATUS_LABELS[t.status]}`,
          icon: FileText,
          to: `/tickets/${t._id}`,
        }))
      : [];
  const items = [...ticketItems, ...matches];

  // Recherche de tickets différée
  useEffect(() => {
    if (q.length < 2) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      listTickets({ q, limit: MAX_TICKETS })
        .then((data) => !cancelled && setTickets({ q, items: data.tickets }))
        .catch(() => !cancelled && setTickets({ q, items: [] }));
    }, SEARCH_DELAY);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q]);

  function go(item) {
    onClose();
    navigate(item.to);
  }

  function onKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((i) => Math.min(i + 1, items.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter' && items[active]) {
      event.preventDefault();
      go(items[active]);
    } else if (event.key === 'Escape') {
      onClose();
    }
  }

  const current = Math.min(active, Math.max(items.length - 1, 0));

  return (
    <div className="palette-backdrop" onMouseDown={onClose}>
      <div
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="Recherche et commandes rapides"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="palette-input">
          <Search size={18} aria-hidden="true" />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={items[current] ? `${listId}-${current}` : undefined}
            aria-autocomplete="list"
            placeholder="Rechercher un ticket (HD-0042, titre) ou une page…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <kbd>Échap</kbd>
        </div>
        <ul id={listId} className="palette-list" role="listbox">
          {items.length === 0 ? (
            <li className="palette-empty">
              {q.length >= 2 && tickets.q !== q ? 'Recherche…' : 'Aucun résultat'}
            </li>
          ) : (
            items.map((item, index) => {
              const Icon = item.icon ?? ArrowRight;
              return (
                <li
                  key={`${item.hint}-${item.id}`}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === current}
                  className="palette-item"
                  onMouseMove={() => setActive(index)}
                  onClick={() => go(item)}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span className="palette-item-label">{item.label}</span>
                  <span className="palette-item-hint">{item.hint}</span>
                  {index === current && <CornerDownLeft size={14} aria-hidden="true" />}
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
