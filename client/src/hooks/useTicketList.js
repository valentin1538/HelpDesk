import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { listTickets } from '../api/tickets.js';
import { useSocketEvent } from './useSocket.js';

// Délai de regroupement des rafraîchissements temps réel (plusieurs changements → une requête)
const LIVE_REFRESH_DELAY = 400;

// Filtres conservés dans l'URL : la vue survit au rechargement et au retour depuis le détail d'un ticket
const FILTER_KEYS = ['tab', 'priority', 'category', 'assignee', 'sla', 'q', 'page'];

/**
 * US03 / US04 — État d'une liste de tickets (filtres dans l'URL, chargement, recherche différée).
 *   tabs       : [{ key, label, statuses? }] — `statuses` absent = pas de filtre de statut
 *   defaultTab : onglet affiché quand l'URL n'en précise pas
 *   base       : paramètres fixes de la vue (ex. { createdBy: 'me' } pour « Mes tickets »)
 */
export function useTicketList({ tabs, defaultTab, base = {} }) {
  const [params, setParams] = useSearchParams();
  const filters = Object.fromEntries(FILTER_KEYS.map((key) => [key, params.get(key) ?? '']));
  const tab = tabs.find((t) => t.key === filters.tab) ?? tabs.find((t) => t.key === defaultTab);
  const page = Number.parseInt(filters.page, 10) || 1;

  // Requête envoyée à l'API : une chaîne stable, pour ne recharger que si elle change
  const apiQuery = JSON.stringify({
    ...base,
    status: tab.statuses?.join(','),
    priority: filters.priority,
    category: filters.category,
    assignedTo: filters.assignee,
    sla: filters.sla, // US18 — « overdue » : tickets en retard
    q: filters.q,
    page,
  });

  // `key` : requête à laquelle correspondent data / error. Tant qu'elle diffère de la requête courante,
  // un chargement est en cours (les anciennes données restent affichées, grisées).
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${apiQuery}#${reloadKey}`;
  const [state, setState] = useState({ key: null, data: null, error: null });
  const loading = state.key !== requestKey;

  // US07 / US08 — rafraîchissement temps réel : `liveKey` relance la requête SANS passer en
  // « chargement » (pas de liste grisée), et un échec garde la liste affichée.
  const [liveKey, setLiveKey] = useState(0);
  const liveTimer = useRef(null);
  const scheduleLiveRefresh = () => {
    clearTimeout(liveTimer.current);
    liveTimer.current = setTimeout(() => setLiveKey((k) => k + 1), LIVE_REFRESH_DELAY);
  };
  useEffect(() => () => clearTimeout(liveTimer.current), []);
  useSocketEvent('ticket:changed', scheduleLiveRefresh);

  useEffect(() => {
    let cancelled = false;
    const key = `${apiQuery}#${reloadKey}`;
    listTickets(JSON.parse(apiQuery))
      .then((data) => !cancelled && setState({ key, data, error: null }))
      .catch(
        (error) =>
          !cancelled &&
          setState((c) => ({ ...c, key, error: c.data && c.key === key ? null : error })),
      );
    return () => {
      cancelled = true;
    };
  }, [apiQuery, reloadKey, liveKey]);

  /** Modifie un ou plusieurs filtres ; on revient toujours à la page 1 (sauf changement de page). */
  const update = useCallback(
    (changes) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (!('page' in changes)) next.delete('page');
          for (const [key, value] of Object.entries(changes)) {
            const isDefault = key === 'tab' && value === defaultTab;
            if (value === '' || value == null || isDefault || (key === 'page' && value <= 1)) {
              next.delete(key);
            } else {
              next.set(key, String(value));
            }
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams, defaultTab],
  );

  // Recherche : saisie locale, appliquée 300 ms après la dernière frappe
  const [search, setSearch] = useState(filters.q);
  // Si l'URL change d'ailleurs (« Effacer les filtres », retour arrière), le champ suit
  const [syncedQ, setSyncedQ] = useState(filters.q);
  if (syncedQ !== filters.q) {
    setSyncedQ(filters.q);
    setSearch(filters.q);
  }
  useEffect(() => {
    if (search === filters.q) return undefined;
    const timer = setTimeout(() => update({ q: search }), 300);
    return () => clearTimeout(timer);
  }, [search, filters.q, update]);

  // Page devenue vide (ex. dernier ticket d'une page pris en charge, ou URL d'une ancienne page) :
  // on revient à la dernière page existante au lieu d'afficher une liste vide sans pagination
  const totalPages = state.data?.pagination.totalPages;
  useEffect(() => {
    if (totalPages && page > totalPages) update({ page: totalPages });
  }, [totalPages, page, update]);

  const hasFilters = Boolean(
    filters.priority || filters.category || filters.assignee || filters.sla || filters.q,
  );

  const tabCounts = useMemo(() => {
    const byStatus = state.data?.counts?.byStatus;
    if (!byStatus) return {};
    const total = (statuses) =>
      (statuses ?? Object.keys(byStatus)).reduce((sum, s) => sum + (byStatus[s] ?? 0), 0);
    return Object.fromEntries(tabs.map((t) => [t.key, total(t.statuses)]));
  }, [state.data, tabs]);

  return {
    data: state.data,
    error: state.error,
    loading,
    filters,
    tab: tab.key,
    page,
    tabCounts,
    hasFilters,
    search,
    setSearch,
    update,
    clearFilters: () => update({ priority: '', category: '', assignee: '', sla: '', q: '' }),
    reload: () => setReloadKey((k) => k + 1),
  };
}
