import { PRIORITY_LABELS } from '../../constants/labels.js';

// De la plus urgente à la moins urgente, comme dans la file du support
const ORDER = ['critical', 'high', 'medium', 'low'];

/** US12 — Sélecteur de priorité (support) dans le panneau Gestion. */
export default function PrioritySelect({ value, disabled, onChange }) {
  return (
    <select
      className={`input property-select priority-${value}`}
      aria-label="Changer la priorité"
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      {ORDER.map((priority) => (
        <option key={priority} value={priority}>
          {PRIORITY_LABELS[priority]}
        </option>
      ))}
    </select>
  );
}
