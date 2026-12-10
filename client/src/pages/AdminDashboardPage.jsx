import { useEffect, useRef, useState } from 'react';
import { CircleAlert, CircleCheckBig, Clock3, Hourglass, Inbox, Layers } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { getOverview } from '../api/stats.js';
import StarRating from '../components/satisfaction/StarRating.jsx';
import BarList from '../components/stats/BarList.jsx';
import TimelineChart from '../components/stats/TimelineChart.jsx';
import WorkloadChart from '../components/stats/WorkloadChart.jsx';
import Card from '../components/ui/Card.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { CATEGORY_LABELS, PRIORITY_LABELS, STATUS_LABELS } from '../constants/labels.js';
import { useSocketEvent } from '../hooks/useSocket.js';
import { formatDuration } from '../utils/format.js';

const PERIODS = [
  { value: '7', label: '7 jours' },
  { value: '30', label: '30 jours' },
  { value: '90', label: '90 jours' },
];
const STATUS_ORDER = ['open', 'in_progress', 'waiting_user', 'resolved', 'closed'];
// Rafraîchissement temps réel regroupé : une rafale de changements → une seule requête
const LIVE_REFRESH_DELAY = 1500;

function Kpi({ icon: Icon, label, value, hint }) {
  return (
    <Card>
      <div className="stat-label">
        <span className="stat-icon">
          <Icon size={16} aria-hidden="true" />
        </span>
        {label}
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-hint">{hint}</div>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="bento" aria-busy="true" aria-label="Chargement des statistiques">
      {[1, 2, 3, 4].map((n) => (
        <div key={n} className="skeleton" style={{ height: 118, borderRadius: 16 }} />
      ))}
      <div className="skeleton bento-full" style={{ height: 300, borderRadius: 16 }} />
    </div>
  );
}

/**
 * US10 — Tableau de bord de l'administrateur (Aggregation Pipeline, GET /api/stats/overview).
 * Période dans l'URL (?period=7|30|90). Les chiffres se mettent à jour en direct : l'admin est
 * dans la room `staff`, chaque `ticket:changed` déclenche un rechargement discret.
 */
export default function AdminDashboardPage() {
  const [params, setParams] = useSearchParams();
  const period = PERIODS.some((p) => p.value === params.get('period'))
    ? params.get('period')
    : '30';
  const [state, setState] = useState({ key: null, data: null, error: null });
  const [liveKey, setLiveKey] = useState(0);
  const liveTimer = useRef(null);

  useEffect(() => {
    let cancelled = false;
    getOverview(period)
      .then((data) => !cancelled && setState({ key: period, data, error: null }))
      .catch((error) => !cancelled && setState((s) => ({ ...s, key: period, error })));
    return () => {
      cancelled = true;
    };
  }, [period, liveKey]);

  useSocketEvent('ticket:changed', () => {
    clearTimeout(liveTimer.current);
    liveTimer.current = setTimeout(() => setLiveKey((k) => k + 1), LIVE_REFRESH_DELAY);
  });
  useEffect(() => () => clearTimeout(liveTimer.current), []);

  const { data, error } = state;
  const loading = state.key !== period;

  const periodSwitch = (
    <div className="segmented" role="group" aria-label="Période">
      {PERIODS.map((p) => (
        <button
          key={p.value}
          type="button"
          aria-pressed={period === p.value}
          onClick={() => setParams(p.value === '30' ? {} : { period: p.value }, { replace: true })}
        >
          {p.label}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <PageHeader
        title="Tableau de bord"
        description="Volumes, délais et charge de l’équipe support — mis à jour en direct."
        actions={periodSwitch}
      />

      {error && (
        <p className="alert" role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          {error.message}
        </p>
      )}

      {!data ? (
        !error && <DashboardSkeleton />
      ) : (
        <div className={`bento${loading ? ' is-refreshing' : ''}`}>
          <Kpi
            icon={Inbox}
            label="Tickets déclarés"
            value={data.totals.created}
            // US22 — doublons évités : rattachements « Je suis aussi impacté » sur la période
            hint={
              data.incidents.avoided
                ? `sur ${data.period.days} jours · ${data.incidents.avoided} doublon${data.incidents.avoided > 1 ? 's' : ''} évité${data.incidents.avoided > 1 ? 's' : ''}`
                : `sur ${data.period.days} jours`
            }
          />
          <Kpi
            icon={CircleCheckBig}
            label="Tickets résolus"
            value={data.totals.resolved}
            hint={`sur ${data.period.days} jours`}
          />
          <Kpi
            icon={Layers}
            label="À traiter"
            value={data.totals.backlog}
            hint={
              data.totals.unassigned
                ? `dont ${data.totals.unassigned} non assigné${data.totals.unassigned > 1 ? 's' : ''}`
                : 'tous pris en charge'
            }
          />
          <Kpi
            icon={Clock3}
            label="Délai de résolution"
            value={formatDuration(data.resolution.medianHours)}
            hint={
              data.resolution.count
                ? `médiane · moyenne ${formatDuration(data.resolution.avgHours)}`
                : 'aucun ticket résolu'
            }
          />

          <Card
            className="bento-full"
            title={`Tickets déclarés et résolus par ${data.granularity === 'week' ? 'semaine' : 'jour'}`}
          >
            <TimelineChart timeline={data.timeline} granularity={data.granularity} />
          </Card>

          <Card className="bento-wide" title="Tickets déclarés par catégorie">
            <BarList
              label="Tickets déclarés par catégorie"
              items={data.byCategory.map((c) => ({
                key: c.category,
                label: CATEGORY_LABELS[c.category],
                value: c.count,
              }))}
            />
          </Card>

          <Card className="bento-wide" title="Délai de résolution par catégorie (médiane)">
            <BarList
              label="Délai médian de résolution par catégorie"
              items={[...data.resolutionByCategory]
                .sort((a, b) => b.medianHours - a.medianHours)
                .map((c) => ({
                  key: c.category,
                  label: CATEGORY_LABELS[c.category],
                  value: c.medianHours,
                  display: formatDuration(c.medianHours),
                  note: `${c.count} ticket${c.count > 1 ? 's' : ''}`,
                }))}
            />
          </Card>

          <Card className="bento-wide" title="Charge actuelle du support">
            <WorkloadChart workload={data.workload} />
          </Card>

          <Card className="bento-wide" title="Statut des tickets déclarés">
            <BarList
              label="Statut actuel des tickets déclarés sur la période"
              items={STATUS_ORDER.filter((s) => data.byStatus[s]).map((s) => ({
                key: s,
                label: STATUS_LABELS[s],
                value: data.byStatus[s],
              }))}
            />
            <p className="stat-hint chart-footnote">
              <Hourglass size={12} aria-hidden="true" /> Prise en charge en{' '}
              {formatDuration(data.firstResponse.medianHours)} (médiane), moyenne{' '}
              {formatDuration(data.firstResponse.avgHours)}.
            </p>
          </Card>

          {/* US18 — respect du délai cible (tickets résolus sur la période) */}
          <Card className="bento-full" title="Respect des délais cibles (SLA)">
            {data.sla.resolved === 0 ? (
              <p className="chart-empty">Aucun ticket résolu sur la période.</p>
            ) : (
              <div className="satisfaction-stats">
                <div className="satisfaction-score">
                  <span className="stat-value">
                    {data.sla.respectedRate}
                    <span className="satisfaction-max"> %</span>
                  </span>
                  <span className="stat-hint">
                    des {data.sla.resolved} tickets résolus l’ont été dans le délai de leur priorité
                  </span>
                  <span className={`stat-hint${data.sla.overdue ? ' sla-overdue-hint' : ''}`}>
                    {data.sla.overdue
                      ? `${data.sla.overdue} ticket${data.sla.overdue > 1 ? 's' : ''} en retard en ce moment`
                      : 'Aucun ticket en retard en ce moment'}
                  </span>
                </div>
                <BarList
                  label="Taux de respect du délai par priorité"
                  max={100}
                  items={data.sla.byPriority
                    .filter((p) => p.resolved > 0)
                    .map((p) => ({
                      key: p.priority,
                      label: `${PRIORITY_LABELS[p.priority]} · ${p.targetHours} h`,
                      value: p.respectedRate,
                      display: `${p.respectedRate} %`,
                      note: `${p.resolved} résolu${p.resolved > 1 ? 's' : ''}`,
                    }))}
                />
              </div>
            )}
          </Card>

          {/* US19 — satisfaction des demandeurs (notes données sur la période) */}
          <Card className="bento-full" title="Satisfaction des demandeurs">
            {data.satisfaction.count === 0 ? (
              <p className="chart-empty">Aucune note sur la période.</p>
            ) : (
              <div className="satisfaction-stats">
                <div className="satisfaction-score">
                  <span className="stat-value">
                    {data.satisfaction.average.toLocaleString('fr-FR')}
                    <span className="satisfaction-max"> / 5</span>
                  </span>
                  <StarRating value={Math.round(data.satisfaction.average)} size={18} />
                  <span className="stat-hint">
                    {data.satisfaction.count} avis · {data.satisfaction.satisfiedRate} % satisfaits
                    (4 ou 5)
                  </span>
                </div>
                <BarList
                  label="Répartition des notes de satisfaction"
                  items={[5, 4, 3, 2, 1].map((n) => ({
                    key: String(n),
                    label: `${n} étoile${n > 1 ? 's' : ''}`,
                    value: data.satisfaction.distribution[n],
                  }))}
                />
              </div>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
