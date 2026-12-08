import { useContext } from 'react';
import { ToastContext } from '../context/ToastContext.js';

/** const toast = useToast(); toast({ title, description, to, icon }) */
export function useToast() {
  const toast = useContext(ToastContext);
  if (!toast) throw new Error('useToast doit être utilisé à l’intérieur de <ToastProvider>');
  return toast;
}
