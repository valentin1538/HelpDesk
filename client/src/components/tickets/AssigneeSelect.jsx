import { fullName } from '../../utils/format.js';

/**
 * US11 — Sélecteur d'assignation (administrateur) : membres actifs du support avec leur charge,
 * ou « Non assigné ». La valeur envoyée est l'identifiant choisi, ou null pour désassigner.
 */
export default function AssigneeSelect({ ticket, staff, disabled, onAssign }) {
  const current = ticket.assignedTo?._id ?? '';
  // Assigné qui n'est plus dans l'équipe active (compte désactivé) : on l'affiche quand même
  const outsider = ticket.assignedTo && !staff.some((m) => m._id === current);
  return (
    <select
      className="input assignee-select"
      aria-label="Assigner le ticket à"
      value={current}
      disabled={disabled}
      onChange={(event) => onAssign(event.target.value || null)}
    >
      <option value="">Non assigné</option>
      {outsider && (
        <option value={current} disabled>
          {fullName(ticket.assignedTo)} (inactif)
        </option>
      )}
      {staff.map((member) => (
        <option key={member._id} value={member._id}>
          {fullName(member)} ({member.activeTickets} en charge)
        </option>
      ))}
    </select>
  );
}
