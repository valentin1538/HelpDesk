import { useEffect, useRef, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { fullName } from '../../utils/format.js';
import FormField from '../FormField.jsx';
import Button from '../ui/Button.jsx';

/**
 * Nommer un administrateur : action sensible (tous les droits, dont nommer d'autres admins).
 * L'admin confirme avec SON mot de passe — une session laissée ouverte ne suffit pas.
 * <dialog> natif : focus piégé, Échap pour fermer, fond inerte.
 */
export default function PromoteAdminDialog({ target, onConfirm, onCancel }) {
  const ref = useRef(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (target && !dialog.open) dialog.showModal();
    if (!target && dialog.open) dialog.close();
  }, [target]);

  async function handleSubmit(event) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await onConfirm(password);
      setPassword('');
    } catch (err) {
      setError(err.details?.currentPassword ?? err.message);
    } finally {
      setPending(false);
    }
  }

  function cancel() {
    setPassword('');
    setError(null);
    onCancel();
  }

  return (
    <dialog ref={ref} className="dialog" onCancel={cancel} aria-labelledby="promote-title">
      {target && (
        <form onSubmit={handleSubmit} noValidate>
          <div className="dialog-icon" aria-hidden="true">
            <ShieldAlert size={22} />
          </div>
          <h2 id="promote-title" className="dialog-title">
            Nommer {fullName(target)} administrateur ?
          </h2>
          <p className="dialog-text">
            Il ou elle aura tous les droits : gestion des comptes, statistiques, assignation de tous
            les tickets. Confirmez avec votre mot de passe.
          </p>
          <FormField
            label="Votre mot de passe"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setError(null);
            }}
            error={error}
            required
          />
          <div className="dialog-actions">
            <Button variant="ghost" onClick={cancel} disabled={pending}>
              Annuler
            </Button>
            <Button type="submit" loading={pending} disabled={!password}>
              Nommer administrateur
            </Button>
          </div>
        </form>
      )}
    </dialog>
  );
}
