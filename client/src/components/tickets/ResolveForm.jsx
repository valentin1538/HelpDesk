import { useState } from 'react';
import { CircleCheckBig } from 'lucide-react';
import FormField from '../FormField.jsx';
import Button from '../ui/Button.jsx';

const MIN_LENGTH = 10;

/**
 * RG11 — Note de résolution, demandée avant de passer un ticket à « Résolu » : elle explique au
 * demandeur ce qui a été fait (affichée sur le ticket, dans sa notification) et reste dans l'historique.
 */
export default function ResolveForm({ pending, error, onSubmit, onCancel }) {
  const [note, setNote] = useState('');
  const [localError, setLocalError] = useState(null);

  function handleSubmit(event) {
    event.preventDefault();
    if (note.trim().length < MIN_LENGTH) {
      setLocalError(`Expliquez ce qui a été fait (${MIN_LENGTH} caractères au moins)`);
      return;
    }
    onSubmit(note.trim());
  }

  return (
    <form className="resolve-form" onSubmit={handleSubmit} noValidate>
      <FormField
        as="textarea"
        label="Note de résolution"
        name="resolution"
        rows={4}
        autoFocus
        placeholder="Ce qui a été fait, et ce que le demandeur doit vérifier…"
        hint="Visible par le demandeur et conservée dans l’historique."
        value={note}
        onChange={(event) => {
          setNote(event.target.value);
          setLocalError(null);
        }}
        error={localError ?? error}
        maxLength={2000}
      />
      <div className="resolve-form-actions">
        <Button type="submit" icon={CircleCheckBig} loading={pending} block>
          Marquer résolu
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={pending} block>
          Annuler
        </Button>
      </div>
    </form>
  );
}
