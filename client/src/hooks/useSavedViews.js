import { useContext } from 'react';
import { SavedViewsContext } from '../context/SavedViewsContext.js';

/** const { views, add, remove } = useSavedViews(); */
export function useSavedViews() {
  const value = useContext(SavedViewsContext);
  if (!value)
    throw new Error('useSavedViews doit être utilisé à l’intérieur de <SavedViewsProvider>');
  return value;
}

/**
 * Adresse canonique d'une liste filtrée : paramètres triés, sans la page (un favori ouvre toujours
 * la première page). Sert à enregistrer un filtre et à reconnaître le filtre actif.
 */
export function canonicalPath(pathname, search) {
  const params = new URLSearchParams(search);
  params.delete('page');
  params.sort();
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}
