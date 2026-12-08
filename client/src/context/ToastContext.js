import { createContext } from 'react';

/** Fonction `toast({ title, description, to })` fournie par <ToastProvider> (cf. hooks/useToast.js). */
export const ToastContext = createContext(null);
