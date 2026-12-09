import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Check, Megaphone, UserPlus } from 'lucide-react';
import { Link } from 'react-router';
import { joinIncident, listActiveIncidents } from '../../api/incidents.js';
import { isStaff } from '../../constants/workflow.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useSocketEvent } from '../../hooks/useSocket.js';
import { useToast } from '../../hooks/useToast.js';
import Button from '../ui/Button.jsx';

/**
 * US22 — Bandeau « incident en cours », chez TOUS les utilisateurs connectés.
 * Le serveur diffuse `incident:declared` / `incident:ended` à tous ; le bandeau relit alors
 * GET /api/incidents/active, qui indique ce qui concerne l'utilisateur (déjà rattaché…).
 */
export default function IncidentBanner() {
  const { user } = useAuth();
  const toast = useToast();
  const [incidents, setIncidents] = useState([]);
  const [pending, setPending] = useState(null);

  const load = useCallback(async () => {
    try {
      setIncidents(await listActiveIncidents());
    } catch {
      // bandeau informatif : en cas d'erreur, la page reste utilisable
    }
  }, []);

  // chargement initial (ignoré si le composant est démonté avant la réponse)
  useEffect(() => {
    let alive = true;
    listActiveIncidents()
      .then((list) => alive && setIncidents(list))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useSocketEvent('incident:declared', ({ incident }) => {
    load();
    toast({
      icon: Megaphone,
      title: 'Incident en cours',
      description: incident.title,
    });
  });
  useSocketEvent('incident:ended', load);

  async function join(incident) {
    setPending(incident.ticketId);
    try {
      await joinIncident(incident.ticketId);
      toast({
        icon: Check,
        title: 'Vous êtes rattaché à l’incident',
        description: 'Vous serez notifié de sa résolution.',
        to: `/tickets/${incident.ticketId}`,
      });
      await load();
    } catch (err) {
      toast({ title: 'Rattachement impossible', description: err.message });
    } finally {
      setPending(null);
    }
  }

  if (incidents.length === 0) return null;

  return (
    <div className="incident-banners" role="region" aria-label="Incidents en cours">
      {incidents.map((incident) => {
        const follows = incident.mine || incident.impactedByMe;
        return (
          <div key={incident.ticketId} className="incident-banner">
            <span className="incident-banner-icon" aria-hidden="true">
              <Megaphone size={18} />
            </span>
            <div className="incident-banner-text">
              <p className="incident-banner-title">Incident en cours : {incident.title}</p>
              <p className="incident-banner-message">
                {incident.message || 'Le support est mobilisé.'}{' '}
                <span className="incident-banner-count">
                  {incident.reports} personne{incident.reports > 1 ? 's' : ''} concernée
                  {incident.reports > 1 ? 's' : ''}
                </span>
              </p>
            </div>
            {isStaff(user) || follows ? (
              <Button
                as={Link}
                to={`/tickets/${incident.ticketId}`}
                size="sm"
                variant="ghost"
                icon={ArrowRight}
              >
                {isStaff(user) ? 'Voir le ticket' : 'Suivre'}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                icon={UserPlus}
                loading={pending === incident.ticketId}
                onClick={() => join(incident)}
              >
                Je suis aussi impacté
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}
