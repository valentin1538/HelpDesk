import http from './http.js';

/** Appels de l'API tickets. Chaque fonction renvoie directement les données utiles. */

// US02 — POST /api/tickets → { ticket }
export async function createTicket({ title, description, category, priority }) {
  const { data } = await http.post('/tickets', { title, description, category, priority });
  return data.ticket;
}

// US05 — GET /api/tickets/:id → { ticket, people }
export async function getTicket(id) {
  const { data } = await http.get(`/tickets/${id}`);
  return data;
}

// US05 — PATCH /api/tickets/:id/status → { ticket }   (RG11 : `resolution` requise pour « resolved »)
export async function changeStatus(id, status, resolution) {
  const { data } = await http.patch(`/tickets/${id}/status`, { status, resolution });
  return data.ticket;
}

// US19 — POST /api/tickets/:id/satisfaction { rating, comment? } → { ticket }
export async function rateTicket(id, rating, comment) {
  const { data } = await http.post(`/tickets/${id}/satisfaction`, { rating, comment });
  return data.ticket;
}

// US05 — PATCH /api/tickets/:id/assign → { ticket }   (assignedTo : id, 'me' ou null)
export async function assignTicket(id, assignedTo) {
  const { data } = await http.patch(`/tickets/${id}/assign`, { assignedTo });
  return data.ticket;
}

// US03 / US04 — GET /api/tickets?status=&priority=&category=&assignedTo=&createdBy=&q=&sort=&page=
//   → { tickets, pagination, counts }   (paramètres vides non envoyés)
export async function listTickets(filters = {}) {
  const params = Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== undefined && value !== ''),
  );
  const { data } = await http.get('/tickets', { params });
  return data;
}

// US12 — PATCH /api/tickets/:id/priority → { ticket }   (support uniquement)
export async function changePriority(id, priority) {
  const { data } = await http.patch(`/tickets/${id}/priority`, { priority });
  return data.ticket;
}
