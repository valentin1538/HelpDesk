import { useEffect, useState } from 'react';
import { CircleAlert, Lock, MessagesSquare, Send } from 'lucide-react';
import { addComment, listComments } from '../../api/comments.js';
import FormField from '../FormField.jsx';
import Avatar from '../ui/Avatar.jsx';
import Badge from '../ui/Badge.jsx';
import Button from '../ui/Button.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import { ROLE_LABELS } from '../../constants/labels.js';
import { isStaff } from '../../constants/workflow.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useSocketEvent } from '../../hooks/useSocket.js';
import { typingLabel, useTyping } from '../../hooks/useTyping.js';
import { formatDateTime, formatRelative, fullName } from '../../utils/format.js';

const MAX_LENGTH = 5000;

function CommentItem({ comment }) {
  const author = comment.author;
  return (
    <li className={`comment${comment.isInternal ? ' comment-internal' : ''}`}>
      <Avatar firstName={author?.firstName} lastName={author?.lastName} size={32} />
      <div className="comment-content">
        <div className="comment-header">
          <span className="comment-author">{fullName(author)}</span>
          {author?.role && author.role !== 'user' && (
            <span className="comment-role">{ROLE_LABELS[author.role]}</span>
          )}
          {comment.isInternal && (
            <Badge tone="accent">
              <Lock size={12} aria-hidden="true" /> Note interne
            </Badge>
          )}
          <time
            className="comment-time"
            dateTime={comment.createdAt}
            title={formatDateTime(comment.createdAt)}
          >
            {formatRelative(comment.createdAt)}
          </time>
        </div>
        <p className="comment-body">{comment.content}</p>
      </div>
    </li>
  );
}

/**
 * US06 — Fil de discussion du ticket.
 *  - lecture paginée (page 1 = les messages les plus récents, bouton pour charger les précédents)
 *  - envoi d'un message ; le support peut en faire une note interne (RG6 : jamais renvoyée à un `user`)
 *  - ticket fermé : plus de commentaire possible (RG7)
 * Les droits et les règles restent appliqués par le serveur : ce composant ne fait que guider l'interface.
 */
export default function CommentThread({ ticket, readOnly = false }) {
  const { user } = useAuth();
  const staff = isStaff(user);
  const closed = ticket.status === 'closed';
  // Textes selon le point de vue : le support répond au demandeur ; un technicien qui a lui-même
  // déclaré le ticket est un demandeur comme un autre.
  const supportView = staff && ticket.createdBy?._id !== user._id;

  const [comments, setComments] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadMorePending, setLoadMorePending] = useState(false);
  const [content, setContent] = useState('');
  const [internal, setInternal] = useState(false);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  // US16 — « en train d'écrire… »
  const { typers, notifyTyping, stopTyping } = useTyping(ticket._id);

  // Ajoute un message s'il n'est pas déjà affiché : le sien arrive deux fois (réponse du POST + diffusion)
  const append = (comment) =>
    setComments((current) =>
      current.some((c) => c._id === comment._id) ? current : [...current, comment],
    );

  // US07 — messages des autres participants en direct (le serveur n'envoie les notes internes
  // qu'au support : RG6).
  useSocketEvent('comment:created', ({ comment }) => {
    if (comment.ticket !== ticket._id) return;
    append(comment);
  });

  // Le composant est monté par ticket (`key` côté page) : `loading` démarre à true, rien à réarmer.
  useEffect(() => {
    let cancelled = false;
    listComments(ticket._id, { page: 1 })
      .then((result) => {
        if (cancelled) return;
        setComments(result.comments);
        setPagination(result.pagination);
        setError(null);
      })
      .catch((err) => !cancelled && setError(err))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [ticket._id]);

  async function loadPrevious() {
    if (!pagination) return;
    setLoadMorePending(true);
    setError(null);
    try {
      const result = await listComments(ticket._id, { page: pagination.page + 1 });
      // les pages vont du plus récent au plus ancien : les précédents se placent devant.
      // Un message posté entre-temps décale la pagination : on écarte ceux déjà affichés.
      setComments((current) => {
        const shown = new Set(current.map((c) => c._id));
        return [...result.comments.filter((c) => !shown.has(c._id)), ...current];
      });
      setPagination(result.pagination);
    } catch (err) {
      setError(err);
    } finally {
      setLoadMorePending(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!content.trim()) {
      setError({ details: { content: 'Le message ne peut pas être vide' } });
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const comment = await addComment(ticket._id, { content, isInternal: internal });
      append(comment);
      stopTyping();
      setContent('');
      setInternal(false);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  const hasPrevious = pagination && pagination.page < pagination.totalPages;

  return (
    <div className="comments">
      {/* Erreur par champ → affichée sous le champ uniquement ; erreur générale → alerte */}
      {error && !error.details && (
        <p className="alert" role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          {error.message}
        </p>
      )}

      {loading ? (
        <div className="comment-skeleton" aria-busy="true" aria-label="Chargement de la discussion">
          <div className="skeleton" style={{ height: 56, borderRadius: 12 }} />
          <div className="skeleton" style={{ height: 56, borderRadius: 12 }} />
        </div>
      ) : comments.length === 0 ? (
        <EmptyState
          icon={MessagesSquare}
          title="Aucun message pour l’instant"
          description={
            supportView
              ? 'Écrivez au demandeur pour l’informer ou lui demander une précision, ou ajoutez une note interne pour l’équipe.'
              : 'Posez une question ou donnez une précision : le support et vous êtes les seuls à voir ce fil.'
          }
        />
      ) : (
        <>
          {hasPrevious && (
            <div className="comment-more">
              <Button variant="ghost" size="sm" loading={loadMorePending} onClick={loadPrevious}>
                Voir les messages précédents
              </Button>
            </div>
          )}
          <ul className="comment-list">
            {comments.map((comment) => (
              <CommentItem key={comment._id} comment={comment} />
            ))}
          </ul>
        </>
      )}

      <p className="comment-typing" aria-live="polite">
        {typers.length > 0 && (
          <>
            <span className="typing-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            {typingLabel(typers)}
          </>
        )}
      </p>

      {closed ? (
        <p className="comment-closed">
          {supportView
            ? 'Ce ticket est fermé : la discussion est close.'
            : 'Ce ticket est fermé : la discussion est close. Déclarez un nouvel incident si le problème revient.'}
        </p>
      ) : readOnly ? (
        <p className="comment-closed">
          Vous suivez cet incident en lecture seule : la discussion se fait entre le demandeur et le
          support.
        </p>
      ) : (
        <form className="comment-form" onSubmit={handleSubmit} noValidate>
          <FormField
            as="textarea"
            label={supportView && internal ? 'Note interne' : 'Votre message'}
            name="content"
            rows={3}
            placeholder={
              supportView
                ? internal
                  ? 'Diagnostic, piste, information pour l’équipe…'
                  : 'Répondez au demandeur, demandez une précision…'
                : 'Précisez votre demande, répondez au support…'
            }
            value={content}
            onChange={(event) => {
              setContent(event.target.value);
              if (event.target.value.trim()) notifyTyping(staff && internal);
              else stopTyping();
              if (error?.details?.content) setError(null);
            }}
            error={error?.details?.content}
            maxLength={MAX_LENGTH}
            counter
          />

          {staff && (
            <label className="comment-options">
              <input
                type="checkbox"
                checked={internal}
                onChange={(event) => setInternal(event.target.checked)}
              />
              Note interne — visible uniquement par le support, jamais par le demandeur.
            </label>
          )}

          <div className="comment-form-actions">
            <Button type="submit" icon={Send} loading={submitting}>
              {submitting ? 'Envoi…' : 'Envoyer'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
