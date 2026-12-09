import { useCallback, useEffect, useRef, useState } from 'react';
import { Megaphone, Users } from 'lucide-react';
import { Link } from 'react-router';
import { listMassIncidents } from '../../api/incidents.js';
import { CATEGORY_LABELS } from '../../constants/labels.js';
import { useSocketEvent } from '../../hooks/useSocket.js';
import { formatRelative } from '../../utils/format.js';
import PriorityBadge from '../tickets/PriorityBadge.jsx';
import StatusBadge from '../tickets/StatusBadge.jsx';

const LIVE_DEBOUNCE_MS = 800;

/**
 * US22 — Incidents groupés en tête de la file du support : tickets à traiter qui atteignent le seuil
 * de signalements (demandeur + personnes rattachées), ou annoncés comme incident en cours.
 * Mis à jour en direct (rattachements, statuts, annonces).
 */
export default function MassIncidentsPanel() {
  const [data, setData] = useState(null);
  const timer = useRef(null);

  const load = useCallback(async () => {
    try {
      setData(await listMassIncidents());
    } catch {
      setData(null); // la file reste utilisable sans le panneau
    }
  }, []);

  // chargement initial (ignoré si le composant est démonté avant la réponse)
  useEffect(() => {
    let alive = true;
    listMassIncidents()
      .then((result) => alive && setData(result))
      .catch(() => {});
    return () => {
      alive = false;
      clearTimeout(timer.current);
    };
  }, []);

  const scheduleReload = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(load, LIVE_DEBOUNCE_MS);
  };
  useSocketEvent('ticket:changed', scheduleReload);
  useSocketEvent('incident:declared', scheduleReload);
  useSocketEvent('incident:ended', scheduleReload);

  if (!data?.incidents.length) return null;

  return (
    <section className="mass-incidents" aria-labelledby="mass-incidents-title">
      <header className="mass-incidents-header">
        <h2 id="mass-incidents-title" className="mass-incidents-title">
          <Users size={18} aria-hidden="true" />
          Incidents groupés
        </h2>
        <p className="mass-incidents-hint">
          À partir de {data.threshold} signalements, ou annoncés à tous. Traitez le ticket une fois
          : les personnes rattachées sont notifiées.
        </p>
      </header>
      <ul className="mass-incidents-list">
        {data.incidents.map((ticket) => {
          const declared = ticket.incident?.declaredAt && !ticket.incident.endedAt;
          return (
            <li key={ticket._id}>
              <Link to={`/tickets/${ticket._id}`} className="mass-incident">
                <span
                  className="mass-incident-count"
                  aria-label={`${ticket.impactCount + 1} signalements`}
                >
                  {ticket.impactCount + 1}
                </span>
                <span className="mass-incident-main">
                  <span className="mass-incident-name">
                    <span className="ticket-key">{ticket.reference}</span> {ticket.title}
                  </span>
                  <span className="mass-incident-meta">
                    {CATEGORY_LABELS[ticket.category]} · signalé {formatRelative(ticket.createdAt)}
                    {ticket.assignedTo &&
                      ` · ${ticket.assignedTo.firstName} ${ticket.assignedTo.lastName}`}
                  </span>
                </span>
                <span className="mass-incident-badges">
                  {declared && (
                    <span className="incident-chip">
                      <Megaphone size={12} aria-hidden="true" />
                      Annoncé
                    </span>
                  )}
                  <PriorityBadge priority={ticket.priority} />
                  <StatusBadge status={ticket.status} />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
