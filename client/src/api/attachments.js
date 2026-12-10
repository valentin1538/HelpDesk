import http from './http.js';

// US17 — POST /api/tickets/:id/attachments (multipart, champ « file ») → { ticket }
export async function uploadAttachment(ticketId, file) {
  const form = new FormData();
  form.append('file', file);
  const { data } = await http.post(`/tickets/${ticketId}/attachments`, form);
  return data.ticket;
}

// US17 — l'image est protégée par le jeton : chargée en blob, puis affichée via une URL locale
export async function fetchAttachment(ticketId, attachmentId) {
  const { data } = await http.get(`/tickets/${ticketId}/attachments/${attachmentId}`, {
    responseType: 'blob',
  });
  return data;
}

// US17 — DELETE /api/tickets/:id/attachments/:attachmentId → { ticket }
export async function deleteAttachment(ticketId, attachmentId) {
  const { data } = await http.delete(`/tickets/${ticketId}/attachments/${attachmentId}`);
  return data.ticket;
}
