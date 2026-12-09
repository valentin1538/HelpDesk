import { useState } from 'react';
import { CircleAlert, Send, Smile } from 'lucide-react';
import { rateTicket } from '../../api/tickets.js';
import FormField from '../FormField.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import StarRating from './StarRating.jsx';

/**
 * US19 — Satisfaction à la clôture.
 *  - demandeur, ticket fermé, pas encore noté : formulaire (note 1 à 5 + commentaire facultatif)
 *  - note donnée : rappel de la note, visible du demandeur et du support
 * Rien pour les autres (rattachés, ticket non fermé).
 */
export default function SatisfactionCard({ ticket, user, onRated }) {
  const isRequester = ticket.createdBy._id === user._id;
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);

  if (ticket.satisfaction) {
    const { rating: given, comment: said } = ticket.satisfaction;
    if (!isRequester && user.role === 'user') return null;
    return (
      <Card title={isRequester ? 'Votre avis' : 'Avis du demandeur'}>
        <StarRating value={given} size={20} />
        {said && <p className="satisfaction-comment">« {said} »</p>}
      </Card>
    );
  }
  if (!isRequester || ticket.status !== 'closed') return null;

  async function handleSubmit(event) {
    event.preventDefault();
    if (!rating) return setError({ message: 'Choisissez une note de 1 à 5' });
    setPending(true);
    setError(null);
    try {
      onRated(await rateTicket(ticket._id, rating, comment.trim() || undefined));
    } catch (err) {
      setError(err);
      setPending(false);
    }
  }

  return (
    <Card className="satisfaction-card">
      <form onSubmit={handleSubmit} noValidate>
        <div className="satisfaction-head">
          <Smile size={20} aria-hidden="true" />
          <div>
            <h2>Comment s’est passée la résolution ?</h2>
            <p className="text-secondary">Votre note aide le support à s’améliorer.</p>
          </div>
        </div>
        <StarRating value={rating} onChange={setRating} />
        {rating > 0 && (
          <FormField
            as="textarea"
            label="Un commentaire ? (facultatif)"
            name="comment"
            rows={2}
            maxLength={500}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            error={error?.details?.comment}
          />
        )}
        {error && !error.details && (
          <p className="field-error" role="alert">
            <CircleAlert size={14} aria-hidden="true" />
            {error.message}
          </p>
        )}
        <Button type="submit" icon={Send} loading={pending} disabled={!rating}>
          Envoyer ma note
        </Button>
      </form>
    </Card>
  );
}
