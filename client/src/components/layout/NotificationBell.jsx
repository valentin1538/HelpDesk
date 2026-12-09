import { useEffect, useId, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCheck,
  CircleDot,
  Inbox,
  Megaphone,
  MessageSquare,
  Star,
  UserCheck,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { useNotifications } from '../../hooks/useNotifications.js';
import { useToast } from '../../hooks/useToast.js';
import { formatDateTime, formatRelative } from '../../utils/format.js';
import Button from '../ui/Button.jsx';

const TYPE_ICONS = {
  ticket_created: Inbox,
  ticket_assigned: UserCheck,
  status_changed: CircleDot,
  new_comment: MessageSquare,
  incident_declared: Megaphone, // US22
  satisfaction_rated: Star, // US19
};

const TOAST_TITLES = {
  ticket_assigned: 'Ticket assigné',
  status_changed: 'Statut mis à jour',
  new_comment: 'Nouveau message',
  incident_declared: 'Incident en cours',
  satisfaction_rated: 'Nouvelle note',
};

const FILTERS = [
  { key: 'all', label: 'Toutes' },
  { key: 'unread', label: 'Non lues' },
];

/**
 * US15 — Centre de notifications : cloche + badge des non lues dans la barre supérieure,
 * panneau avec onglets Toutes / Non lues, « Tout marquer comme lu », chargement des plus anciennes.
 * Un clic sur une notification la marque lue et ouvre le ticket.
 * Les nouvelles notifications arrivent en direct (toast), sauf « nouveau ticket » (déjà signalé
 * par LiveTicketAlerts) et celles du ticket déjà ouvert à l'écran (mis à jour en direct, US07).
 */
export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const center = useNotifications({
    onNew: (notification) => {
      if (notification.type === 'ticket_created') return;
      if (location.pathname === `/tickets/${notification.ticket}`) return;
      toast({
        icon: TYPE_ICONS[notification.type],
        title: TOAST_TITLES[notification.type],
        description: notification.message,
        to: `/tickets/${notification.ticket}`,
      });
    },
  });

  // Fermeture : clic à l'extérieur ou Échap (le focus revient sur la cloche)
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => !rootRef.current?.contains(event.target) && setOpen(false);
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      rootRef.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function openNotification(notification) {
    setOpen(false);
    navigate(`/tickets/${notification.ticket}`);
    if (!notification.read) {
      try {
        await center.markRead(notification._id);
      } catch {
        // sans gravité : elle restera non lue
      }
    }
  }

  const { unreadCount, items, filter } = center;
  const badge = unreadCount > 99 ? '99+' : unreadCount;

  return (
    <div className="notif" ref={rootRef}>
      <Button
        variant="ghost"
        iconOnly
        icon={Bell}
        onClick={() => setOpen((o) => !o)}
        aria-label={
          unreadCount
            ? `Notifications, ${unreadCount} non lue${unreadCount > 1 ? 's' : ''}`
            : 'Notifications'
        }
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
      />
      {unreadCount > 0 && (
        <span className="notif-badge" aria-hidden="true">
          {badge}
        </span>
      )}

      {open && (
        <div className="notif-panel" id={panelId} role="dialog" aria-label="Notifications">
          <div className="notif-header">
            <h2>Notifications</h2>
            <Button
              variant="ghost"
              size="sm"
              icon={CheckCheck}
              disabled={unreadCount === 0}
              onClick={() => center.markAllRead().catch(() => {})}
            >
              Tout marquer comme lu
            </Button>
          </div>

          <div className="notif-filters" role="tablist" aria-label="Filtrer les notifications">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={filter === f.key}
                className="notif-filter"
                onClick={() => center.setFilter(f.key)}
              >
                {f.label}
                {f.key === 'unread' && unreadCount > 0 && <span>{badge}</span>}
              </button>
            ))}
          </div>

          {center.error && (
            <p className="notif-empty" role="alert">
              {center.error.message}
            </p>
          )}

          {items.length === 0 && !center.error ? (
            <div className="notif-empty">
              <BellOff size={20} aria-hidden="true" />
              {filter === 'unread' ? 'Tout est lu.' : 'Aucune notification pour l’instant.'}
            </div>
          ) : (
            <ul className="notif-list">
              {items.map((n) => {
                const Icon = TYPE_ICONS[n.type] ?? Bell;
                return (
                  <li key={n._id}>
                    <button
                      type="button"
                      className={`notif-item${n.read ? '' : ' notif-unread'}`}
                      onClick={() => openNotification(n)}
                    >
                      <span className="notif-icon" aria-hidden="true">
                        <Icon size={16} />
                      </span>
                      <span className="notif-text">
                        <span>{n.message}</span>
                        <time dateTime={n.createdAt} title={formatDateTime(n.createdAt)}>
                          {formatRelative(n.createdAt)}
                        </time>
                      </span>
                      {!n.read && <span className="notif-dot" aria-label="Non lue" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {center.hasMore && (
            <div className="notif-more">
              <Button
                variant="ghost"
                size="sm"
                loading={center.loadingMore}
                onClick={center.loadMore}
              >
                Voir les plus anciennes
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
