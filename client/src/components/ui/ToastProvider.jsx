import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { Link } from 'react-router';
import { ToastContext } from '../../context/ToastContext.js';

const DURATION = 6000;
const MAX_VISIBLE = 3;

function Toast({ toast, onDismiss }) {
  const { id } = toast;
  const onClose = useCallback(() => onDismiss(id), [onDismiss, id]);
  const Icon = toast.icon ?? Bell;
  // Le minuteur s'arrête au survol / au focus : on laisse le temps de lire ou de cliquer
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return undefined;
    const timer = setTimeout(onClose, DURATION);
    return () => clearTimeout(timer);
  }, [paused, onClose]);

  const body = (
    <>
      <span className="toast-icon" aria-hidden="true">
        <Icon size={16} />
      </span>
      <span className="toast-text">
        <strong>{toast.title}</strong>
        {toast.description && <span>{toast.description}</span>}
      </span>
    </>
  );

  return (
    <li
      className="toast"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {toast.to ? (
        <Link to={toast.to} className="toast-body" onClick={onClose}>
          {body}
        </Link>
      ) : (
        <div className="toast-body">{body}</div>
      )}
      <button type="button" className="toast-close" onClick={onClose} aria-label="Fermer">
        <X size={14} />
      </button>
    </li>
  );
}

/**
 * Notifications éphémères (US08 : nouveau ticket pour le support).
 * Zone `aria-live="polite"` : les lecteurs d'écran annoncent le message sans interrompre.
 */
export default function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const toast = useCallback((options) => {
    nextId.current += 1;
    const id = nextId.current;
    setToasts((list) => [...list, { ...options, id }].slice(-MAX_VISIBLE));
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <ol className="toast-region" aria-live="polite" aria-label="Notifications">
        {toasts.map((t) => (
          <Toast key={t.id} toast={t} onDismiss={dismiss} />
        ))}
      </ol>
    </ToastContext.Provider>
  );
}
