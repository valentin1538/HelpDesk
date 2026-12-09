import { useId, useState } from 'react';
import { Star } from 'lucide-react';

const LABELS = ['Très insatisfait', 'Insatisfait', 'Correct', 'Satisfait', 'Très satisfait'];

/**
 * US19 — Choix d'une note de 1 à 5 : groupe de boutons radio (clavier : flèches), étoiles survolables.
 * Sans `onChange` : affichage seul (note déjà donnée).
 */
export default function StarRating({ value, onChange, size = 28 }) {
  const name = useId();
  const [hover, setHover] = useState(0);
  const shown = hover || value || 0;

  if (!onChange) {
    return (
      <span className="stars stars-readonly" aria-label={`${value} sur 5 — ${LABELS[value - 1]}`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Star
            key={n}
            size={size}
            aria-hidden="true"
            className={n <= value ? 'is-on' : ''}
            fill={n <= value ? 'currentColor' : 'none'}
          />
        ))}
      </span>
    );
  }

  return (
    <div className="stars-field">
      <div
        className="stars"
        role="radiogroup"
        aria-label="Votre note, de 1 à 5"
        onMouseLeave={() => setHover(0)}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="star" onMouseEnter={() => setHover(n)}>
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              className="sr-only"
            />
            <Star
              size={size}
              aria-hidden="true"
              className={n <= shown ? 'is-on' : ''}
              fill={n <= shown ? 'currentColor' : 'none'}
            />
            <span className="sr-only">
              {n} — {LABELS[n - 1]}
            </span>
          </label>
        ))}
      </div>
      <span className="stars-caption" aria-hidden="true">
        {shown ? LABELS[shown - 1] : 'Choisissez une note'}
      </span>
    </div>
  );
}
