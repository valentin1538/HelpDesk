import { Ticket } from '../models/index.js';
import { computeSla } from '../models/sla.js';

/**
 * US18 — Au démarrage : calcule l'échéance des tickets créés avant l'US18 (base existante non
 * réinitialisée). Idempotent ; les nouveaux tickets la reçoivent à chaque enregistrement.
 */
export async function backfillSla() {
  const tickets = await Ticket.find({ 'sla.dueAt': { $exists: false } })
    .select('priority status history createdAt resolvedAt')
    .lean();
  if (tickets.length === 0) return 0;
  await Ticket.bulkWrite(
    tickets.map((t) => ({
      updateOne: { filter: { _id: t._id }, update: { $set: { sla: computeSla(t) } } },
    })),
    { timestamps: false },
  );
  return tickets.length;
}
