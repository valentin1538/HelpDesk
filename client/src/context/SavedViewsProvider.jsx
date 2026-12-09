import { useCallback, useEffect, useMemo, useState } from 'react';
import { createView, deleteView, listViews } from '../api/views.js';
import { SavedViewsContext } from './SavedViewsContext.js';

/**
 * Filtres enregistrés, partagés par la barre latérale, la palette de commandes et les listes.
 * Chargés une fois à l'ouverture de l'application, mis à jour localement après chaque ajout / suppression.
 */
export default function SavedViewsProvider({ children }) {
  const [views, setViews] = useState([]);

  useEffect(() => {
    let cancelled = false;
    listViews()
      .then((list) => !cancelled && setViews(list))
      .catch(() => {}); // raccourcis seulement : l'application reste utilisable sans eux
    return () => {
      cancelled = true;
    };
  }, []);

  const add = useCallback(async (name, path) => {
    const view = await createView(name, path);
    setViews((current) => [...current, view]);
    return view;
  }, []);

  const remove = useCallback(async (id) => {
    await deleteView(id);
    setViews((current) => current.filter((v) => v._id !== id));
  }, []);

  const value = useMemo(() => ({ views, add, remove }), [views, add, remove]);
  return <SavedViewsContext.Provider value={value}>{children}</SavedViewsContext.Provider>;
}
