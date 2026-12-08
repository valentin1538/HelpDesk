import { useState } from 'react';
import { STATUS_LABELS } from '../../constants/labels.js';
import { fullName } from '../../utils/format.js';

const SEGMENTS = ['open', 'in_progress', 'waiting_user'];

/**
 * Charge par membre du support : barre empilée des tickets à traiter (ouvert, en cours, en attente),
 * total écrit au bout. Légende toujours visible ; le survol (ou le focus clavier) d'une ligne
 * détaille la répartition — elle est aussi dans le nom accessible de la ligne.
 */
export default function WorkloadChart({ workload }) {
  const [active, setActive] = useState(null);
  const max = Math.max(...workload.map((w) => w.total), 0);
  if (workload.length === 0) return <p className="chart-empty">Aucun membre du support actif.</p>;

  return (
    <div className="workload">
      <ul className="chart-legend" aria-label="Légende">
        {SEGMENTS.map((s) => (
          <li key={s}>
            <span className={`chart-swatch chart-${s}`} aria-hidden="true" />
            {STATUS_LABELS[s]}
          </li>
        ))}
      </ul>
      <ul className="barlist">
        {workload.map((w) => {
          const detail = SEGMENTS.map((s) => `${STATUS_LABELS[s]} ${w[s]}`).join(', ');
          return (
            <li
              key={w.user._id}
              className="barlist-row"
              tabIndex={0}
              aria-label={`${fullName(w.user)} : ${w.total} ticket${w.total > 1 ? 's' : ''} à traiter (${detail})`}
              onMouseEnter={() => setActive(w.user._id)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(w.user._id)}
              onBlur={() => setActive(null)}
            >
              <span className="barlist-label">{fullName(w.user)}</span>
              <span className="barlist-track" aria-hidden="true">
                {max > 0 &&
                  SEGMENTS.filter((s) => w[s] > 0).map((s) => (
                    <span
                      key={s}
                      className={`workload-segment chart-${s}`}
                      style={{ width: `${(w[s] / max) * 100}%` }}
                    />
                  ))}
                {active === w.user._id && w.total > 0 && (
                  <span className="chart-tooltip workload-tooltip" role="presentation">
                    {SEGMENTS.map((s) => (
                      <span key={s}>
                        <span className={`chart-swatch chart-${s}`} />
                        {STATUS_LABELS[s]} <strong>{w[s]}</strong>
                      </span>
                    ))}
                  </span>
                )}
              </span>
              <span className="barlist-value">{w.total}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
