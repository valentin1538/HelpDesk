import { Inbox } from 'lucide-react';
import { isStaff } from '../../constants/workflow.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useSocketEvent } from '../../hooks/useSocket.js';
import { useToast } from '../../hooks/useToast.js';
import { PRIORITY_LABELS } from '../../constants/labels.js';

/**
 * US08 — Le support est prévenu d'un nouveau ticket, quelle que soit la page ouverte.
 * Le serveur n'envoie `ticket:created` qu'à la room `staff` ; on ignore ses propres tickets.
 */
export default function LiveTicketAlerts() {
  const { user } = useAuth();
  const toast = useToast();

  useSocketEvent('ticket:created', ({ ticket }) => {
    if (!isStaff(user) || ticket.createdBy?._id === user._id) return;
    toast({
      icon: Inbox,
      title: `Nouveau ticket ${ticket.reference}`,
      description: `${ticket.title} — priorité ${PRIORITY_LABELS[ticket.priority].toLowerCase()}`,
      to: `/tickets/${ticket._id}`,
    });
  });

  return null;
}
