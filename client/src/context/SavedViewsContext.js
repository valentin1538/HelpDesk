import { createContext } from 'react';

/** { views, add(name, path), remove(id) } — cf. SavedViewsProvider. */
export const SavedViewsContext = createContext(null);
