import { useEffect, useState } from 'react';
import { ArrowRight, Megaphone, UserPlus, Users } from 'lucide-react';
import { Link } from 'react-router';
import { findSimilar, joinIncident } from '../../api/incidents.js';
import { CATEGORY_LABELS } from '../../constants/labels.js';
import { formatRelative } from '../../utils/format.js';
import Button from '../ui/Button.jsx';

const DEBOUNCE_MS = 400;
const MIN_LENGTH = 5;

const reportsLabel = (n) => (n > 1 ? `${n} personnes concernées` : '1 personne concernée');

/**
 * US22 — Pendant la saisie d'un ticket, propose les incidents ouverts similaires (titre, catégorie,
 * récents). « Je suis aussi impacté » rattache le collaborateur au lieu de créer un doublon.
 * Seuls le titre, la catégorie et le nombre de signalements sont affichés (cf. API).
 */
export default function SimilarIncidents({ title, category, onJoined }) {
  const [incidents, setIncidents] = useState([]);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState(null);
  const query = title.trim();

  useEffect(() => {
    if (query.length < MIN_LENGTH) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        setIncidents(await findSimilar(query, category, { signal: controller.signal }));
      } catch {
        // suggestion seulement : une erreur ne doit jamais gêner la déclaration du ticket
        if (!controller.signal.aborted) setIncidents([]);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, category]);

  async function join(incident) {
    setPending(incident._id);
    setError(null);
    try {
      onJoined(await joinIncident(incident._id));
    } catch (err) {
      setError(err.message);
      setPending(null);
    }
  }

  const visible = query.length >= MIN_LENGTH ? incidents : [];

  return (
    <div aria-live="polite">
      {visible.length > 0 && (
        <section className="similar-incidents" aria-labelledby="similar-title">
          <h2 id="similar-title" className="similar-incidents-title">
            <Users size={16} aria-hidden="true" />
            Ce problème est peut-être déjà signalé
          </h2>
          <p className="similar-incidents-hint">
            Rattachez-vous à l’incident existant : vous serez prévenu de sa résolution, sans créer
            de doublon.
          </p>
          {error && (
            <p className="similar-incidents-error" role="alert">
              {error}
            </p>
          )}
          <ul className="similar-incidents-list">
            {visible.map((incident) => (
              <li key={incident._id} className="similar-incident">
                <div className="similar-incident-main">
                  <p className="similar-incident-name">
                    {incident.declared && (
                      <span className="incident-chip">
                        <Megaphone size={12} aria-hidden="true" />
                        Incident en cours
                      </span>
                    )}
                    {incident.title}
                  </p>
                  {incident.message && (
                    <p className="similar-incident-message">{incident.message}</p>
                  )}
                  <p className="similar-incident-meta">
                    {CATEGORY_LABELS[incident.category]} · {reportsLabel(incident.reports)} ·
                    signalé {formatRelative(incident.createdAt)}
                  </p>
                </div>
                {incident.impactedByMe ? (
                  <Button
                    as={Link}
                    to={`/tickets/${incident._id}`}
                    size="sm"
                    variant="ghost"
                    icon={ArrowRight}
                  >
                    Déjà rattaché
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={UserPlus}
                    loading={pending === incident._id}
                    disabled={pending !== null}
                    onClick={() => join(incident)}
                  >
                    Je suis aussi impacté
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
