import { useState } from 'react';
import { Star } from 'lucide-react';
import { useLocation } from 'react-router';
import { canonicalPath, useSavedViews } from '../../hooks/useSavedViews.js';
import { useToast } from '../../hooks/useToast.js';
import Button from '../ui/Button.jsx';

/**
 * Enregistre la liste filtrée affichée (onglet + filtres de l'URL) comme raccourci de la barre
 * latérale. Visible dès qu'un filtre ou un onglet est choisi ; « Enregistré » si ce filtre existe déjà.
 */
export default function SaveViewButton() {
  const { pathname, search } = useLocation();
  const { views, add } = useSavedViews();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const path = canonicalPath(pathname, search);
  if (path === pathname) return null; // aucun filtre : rien à enregistrer
  const existing = views.find((v) => v.path === path);
  if (existing) {
    return (
      <span className="save-view-done" title="Ce filtre est dans la barre latérale">
        <Star size={14} fill="currentColor" aria-hidden="true" /> {existing.name}
      </span>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!name.trim()) return setError('Donnez un nom court à ce filtre');
    setSaving(true);
    try {
      await add(name.trim(), path);
      toast({
        title: 'Filtre enregistré',
        description: `« ${name.trim()} » est dans la barre latérale.`,
        icon: Star,
      });
      setOpen(false);
      setName('');
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <Button variant="ghost" size="sm" icon={Star} onClick={() => setOpen(true)}>
        Enregistrer le filtre
      </Button>
    );
  }
  return (
    <form className="save-view-form" onSubmit={handleSubmit} noValidate>
      <label>
        <span className="sr-only">Nom du filtre</span>
        <input
          className="input"
          autoFocus
          maxLength={40}
          placeholder="Ex. Réseau en cours"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'save-view-error' : undefined}
        />
      </label>
      <Button type="submit" size="sm" loading={saving}>
        Enregistrer
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
        Annuler
      </Button>
      {error && (
        <span id="save-view-error" className="save-view-error" role="alert">
          {error}
        </span>
      )}
    </form>
  );
}
