import { useEffect, useRef, useState } from 'react';
import { Table2 } from 'lucide-react';
import Button from '../ui/Button.jsx';

const SERIES = [
  { key: 'created', label: 'Déclarés', className: 'chart-created' },
  { key: 'resolved', label: 'Résolus', className: 'chart-resolved' },
];
const HEIGHT = 220;
const MARGIN = { top: 12, right: 76, bottom: 26, left: 32 };

const dayLabel = (date, options = { day: 'numeric', month: 'short' }) =>
  new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', options);

/** Maximum « rond » de l'axe et ses graduations (3 à 5 lignes). */
function niceScale(max) {
  if (max <= 4)
    return {
      top: Math.max(max, 1),
      ticks: Array.from({ length: Math.max(max, 1) + 1 }, (_, i) => i),
    };
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough);
  const top = Math.ceil(max / step) * step;
  return { top, ticks: Array.from({ length: top / step + 1 }, (_, i) => i * step) };
}

/**
 * US10 — Tickets déclarés et résolus par jour.
 * Deux séries d'une même grandeur sur un seul axe ; légende + étiquette au bout de chaque courbe.
 * Survol ou flèches du clavier : réticule et infobulle du jour. « Voir les données » : tableau.
 */
export default function TimelineChart({ timeline, granularity = 'day' }) {
  const weekly = granularity === 'week';
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState(null); // index du jour survolé
  const [showTable, setShowTable] = useState(false);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, [showTable]); // la zone du graphique est recréée au retour depuis le tableau

  const max = Math.max(0, ...timeline.flatMap((d) => [d.created, d.resolved]));
  const { top, ticks } = niceScale(max);
  const innerW = Math.max(0, width - MARGIN.left - MARGIN.right);
  const innerH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const x = (i) =>
    MARGIN.left + (timeline.length > 1 ? (i / (timeline.length - 1)) * innerW : innerW / 2);
  const y = (v) => MARGIN.top + innerH - (v / top) * innerH;
  const path = (key) => timeline.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d[key])}`).join(' ');

  // Étiquettes de fin de courbe : écartées si elles se chevauchent
  const last = timeline.length - 1;
  const ends = SERIES.map((s) => ({ ...s, y: y(timeline[last]?.[s.key] ?? 0) }));
  if (Math.abs(ends[0].y - ends[1].y) < 14) {
    const mid = (ends[0].y + ends[1].y) / 2;
    const [upper, lower] = ends[0].y <= ends[1].y ? [ends[0], ends[1]] : [ends[1], ends[0]];
    upper.y = mid - 7;
    lower.y = mid + 7;
  }
  const xTicks = [0, Math.floor(last / 2), last].filter((v, i, a) => a.indexOf(v) === i);

  function pointerMove(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left - MARGIN.left) / innerW;
    setActive(Math.min(last, Math.max(0, Math.round(ratio * last))));
  }
  function keyDown(event) {
    if (event.key === 'ArrowRight') setActive((i) => Math.min(last, (i ?? -1) + 1));
    else if (event.key === 'ArrowLeft') setActive((i) => Math.max(0, (i ?? last + 1) - 1));
    else return;
    event.preventDefault();
  }

  const point = active != null ? timeline[active] : null;
  const total = (key) => timeline.reduce((sum, d) => sum + d[key], 0);

  return (
    <div className="timeline">
      <div className="timeline-head">
        <ul className="chart-legend" aria-label="Légende">
          {SERIES.map((s) => (
            <li key={s.key}>
              <span className={`chart-swatch chart-line ${s.className}`} aria-hidden="true" />
              {s.label} <strong>{total(s.key)}</strong>
            </li>
          ))}
        </ul>
        <Button
          variant="ghost"
          size="sm"
          icon={Table2}
          onClick={() => setShowTable((v) => !v)}
          aria-pressed={showTable}
        >
          {showTable ? 'Voir la courbe' : 'Voir les données'}
        </Button>
      </div>

      {showTable ? (
        <div className="chart-table-wrap">
          <table className="chart-table">
            <caption className="sr-only">
              Tickets déclarés et résolus par {weekly ? 'semaine' : 'jour'}
            </caption>
            <thead>
              <tr>
                <th scope="col">{weekly ? 'Semaine du' : 'Jour'}</th>
                <th scope="col">Déclarés</th>
                <th scope="col">Résolus</th>
              </tr>
            </thead>
            <tbody>
              {timeline.map((d) => (
                <tr key={d.date}>
                  <th scope="row">
                    {dayLabel(
                      d.date,
                      weekly ? undefined : { weekday: 'short', day: 'numeric', month: 'short' },
                    )}
                  </th>
                  <td>{d.created}</td>
                  <td>{d.resolved}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="timeline-plot" ref={wrapRef}>
          {width > 0 && (
            <svg
              width={width}
              height={HEIGHT}
              role="img"
              aria-label={`Tickets par ${weekly ? 'semaine' : 'jour'} : ${total('created')} déclarés, ${total('resolved')} résolus sur la période. Flèches gauche et droite pour parcourir les points.`}
              tabIndex={0}
              onPointerMove={pointerMove}
              onPointerLeave={() => setActive(null)}
              onKeyDown={keyDown}
              onBlur={() => setActive(null)}
            >
              {ticks.map((t) => (
                <g key={t}>
                  <line
                    className="chart-grid"
                    x1={MARGIN.left}
                    x2={MARGIN.left + innerW}
                    y1={y(t)}
                    y2={y(t)}
                  />
                  <text
                    className="chart-axis"
                    x={MARGIN.left - 8}
                    y={y(t)}
                    dy="0.32em"
                    textAnchor="end"
                  >
                    {t}
                  </text>
                </g>
              ))}
              {xTicks.map((i) => (
                <text
                  key={i}
                  className="chart-axis"
                  x={x(i)}
                  y={HEIGHT - 6}
                  textAnchor={i === 0 ? 'start' : i === last ? 'end' : 'middle'}
                >
                  {dayLabel(timeline[i].date)}
                </text>
              ))}
              {SERIES.map((s) => (
                <path key={s.key} className={`chart-path ${s.className}`} d={path(s.key)} />
              ))}
              {ends.map((s) => (
                <text key={s.key} className="chart-end-label" x={x(last) + 10} y={s.y} dy="0.32em">
                  {s.label}
                </text>
              ))}
              {point && (
                <g aria-hidden="true">
                  <line
                    className="chart-crosshair"
                    x1={x(active)}
                    x2={x(active)}
                    y1={MARGIN.top}
                    y2={MARGIN.top + innerH}
                  />
                  {SERIES.map((s) => (
                    <circle
                      key={s.key}
                      className={`chart-dot ${s.className}`}
                      cx={x(active)}
                      cy={y(point[s.key])}
                      r={5}
                    />
                  ))}
                </g>
              )}
            </svg>
          )}
          {point && (
            <div
              className="chart-tooltip timeline-tooltip"
              style={{
                // Bascule à gauche du curseur dans la moitié droite : jamais rogné.
                left: x(active) < width / 2 ? x(active) + 12 : x(active) - 12,
                transform: x(active) < width / 2 ? undefined : 'translateX(-100%)',
                top: MARGIN.top,
                whiteSpace: 'nowrap',
              }}
              aria-live="polite"
            >
              <strong>
                {weekly
                  ? `Semaine du ${dayLabel(point.date, { day: 'numeric', month: 'long' })}${active === last ? ' (en cours)' : ''}`
                  : dayLabel(point.date, { weekday: 'long', day: 'numeric', month: 'long' })}
              </strong>
              {SERIES.map((s) => (
                <span key={s.key}>
                  <span className={`chart-swatch chart-line ${s.className}`} />
                  {s.label} <strong>{point[s.key]}</strong>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
