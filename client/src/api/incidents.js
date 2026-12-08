import http from './http.js';

/** US22 — Incident de masse. */

// GET /api/incidents/similar?title=&category= → incidents ouverts similaires (pendant la saisie)
export async function findSimilar(title, category, { signal } = {}) {
  const params = { title, ...(category && { category }) };
  const { data } = await http.get('/incidents/similar', { params, signal });
  return data.incidents;
}

// GET /api/incidents/active → incidents annoncés en cours (bandeau, tous les utilisateurs)
export async function listActiveIncidents() {
  const { data } = await http.get('/incidents/active');
  return data.incidents;
}

// GET /api/incidents → { incidents, threshold }   (support : incidents groupés)
export async function listMassIncidents() {
  const { data } = await http.get('/incidents');
  return data;
}

// POST /api/tickets/:id/impacted → { ticket }   (« Je suis aussi impacté »)
export async function joinIncident(ticketId) {
  const { data } = await http.post(`/tickets/${ticketId}/impacted`);
  return data.ticket;
}

// POST /api/tickets/:id/incident { message } → { ticket }   (support : annoncer)
export async function declareIncident(ticketId, message) {
  const { data } = await http.post(`/tickets/${ticketId}/incident`, { message });
  return data.ticket;
}

// DELETE /api/tickets/:id/incident → { ticket }   (support : terminer l'annonce)
export async function endIncident(ticketId) {
  const { data } = await http.delete(`/tickets/${ticketId}/incident`);
  return data.ticket;
}
