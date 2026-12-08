import http from './http.js';

// US11 — GET /api/staff → membres actifs du support [{ _id, firstName, lastName, role, activeTickets }]
export async function listStaff() {
  const { data } = await http.get('/staff');
  return data.staff;
}
