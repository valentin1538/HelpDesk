import { useState } from 'react';
import { CircleAlert, Megaphone, MegaphoneOff, Users } from 'lucide-react';
import { declareIncident, endIncident } from '../../api/incidents.js';
import { isStaff } from '../../constants/workflow.js';
import { formatDateTime } from '../../utils/format.js';
import FormField from '../FormField.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';

const ACTIVE = ['open', 'in_progress', 'waiting_user'];
const DEFAULT_MESSAGE = 'Le support est mobilisé. Inutile de déclarer un nouveau ticket.';

/**
 * US22 — Incident de masse sur le détail d'un ticket : nombre de personnes concernées, annonce en
 * cours ; le support annonce l'incident à tous (bandeau temps réel) ou termine l'annonce.
 * L'annonce prend fin automatiquement à la résolution du ticket.
 */
export default function IncidentCard({ ticket, user, impactedByMe, onChange }) {
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  const [composing, setComposing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  const staff = isStaff(user);
  const reports = ticket.impactCount + 1;
  const declared = Boolean(ticket.incident?.declaredAt && !ticket.incident.endedAt);
  const canDeclare = staff && !declared && ACTIVE.includes(ticket.status);

  // Rien à montrer à un demandeur seul sur son ticket
  if (!staff && reports === 1 && !declared) return null;

  async function run(action) {
    setPending(true);
    setError(null);
    try {
      onChange(await action());
      setComposing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Card title="Incident de masse" className="incident-card">
      <p className="incident-card-count">
        <Users size={18} aria-hidden="true" />
        <span>
          <strong>{reports}</strong> personne{reports > 1 ? 's' : ''} concernée
          {reports > 1 ? 's' : ''}
          {ticket.impactCount > 0 && (
            <span className="text-secondary">
              {' '}
              · {ticket.impactCount} rattachée{ticket.impactCount > 1 ? 's' : ''} au lieu d’un
              doublon
            </span>
          )}
        </span>
      </p>

      {impactedByMe && (
        <p className="incident-card-note">
          Vous suivez cet incident : vous serez notifié de chaque étape, jusqu’à sa résolution.
        </p>
      )}

      {declared && (
        <div className="incident-callout">
          <Megaphone size={16} aria-hidden="true" />
          <div>
            <p className="incident-callout-title">Annoncé à tous les utilisateurs</p>
            {ticket.incident.message && <p>{ticket.incident.message}</p>}
            <p className="text-secondary">Depuis le {formatDateTime(ticket.incident.declaredAt)}</p>
          </div>
        </div>
      )}

      {error && (
        <p className="alert" role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          {error}
        </p>
      )}

      {staff && declared && (
        <Button
          variant="secondary"
          icon={MegaphoneOff}
          block
          loading={pending}
          onClick={() => run(() => endIncident(ticket._id))}
        >
          Terminer l’annonce
        </Button>
      )}

      {canDeclare && !composing && (
        <Button variant="secondary" icon={Megaphone} block onClick={() => setComposing(true)}>
          Annoncer un incident en cours
        </Button>
      )}

      {canDeclare && composing && (
        <form
          className="incident-form"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => declareIncident(ticket._id, message.trim()));
          }}
        >
          <FormField
            as="textarea"
            label="Message affiché à tous"
            name="incident-message"
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={300}
            counter
            hint="Bandeau en temps réel chez tous les utilisateurs, retiré à la résolution."
          />
          <div className="incident-form-actions">
            <Button variant="ghost" size="sm" onClick={() => setComposing(false)}>
              Annuler
            </Button>
            <Button type="submit" size="sm" icon={Megaphone} loading={pending}>
              Annoncer à tous
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
