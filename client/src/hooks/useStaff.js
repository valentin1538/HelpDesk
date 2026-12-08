import { useEffect, useState } from 'react';
import { listStaff } from '../api/staff.js';

/**
 * US11 — Membres actifs du support (sélecteur d'assignation, filtre de la file).
 * `enabled` à false : aucune requête (ex. collaborateur, qui n'a pas accès à /api/staff).
 * En cas d'erreur, liste vide : les écrans restent utilisables sans le sélecteur.
 * Renvoie [staff, reload] : reload() recharge la charge de chacun (après une assignation).
 */
export function useStaff(enabled = true) {
  const [staff, setStaff] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    listStaff()
      .then((members) => !cancelled && setStaff(members))
      .catch(() => !cancelled && setStaff([]));
    return () => {
      cancelled = true;
    };
  }, [enabled, reloadKey]);
  return [staff, () => setReloadKey((k) => k + 1)];
}
