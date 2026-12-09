import http from './http.js';

/** Appels de l'API comptes (US14, administrateur). */

// GET /api/users?q=&role=&status=&page= → { users, pagination }
export async function listUsers({ q, role, status, page = 1 } = {}) {
  const params = { page, ...(q && { q }), ...(role && { role }), ...(status && { status }) };
  const { data } = await http.get('/users', { params });
  return data;
}

// PATCH /api/users/:id  { role?, isActive?, currentPassword? } → { user }
//   currentPassword : mot de passe de l'admin connecté, requis pour nommer un administrateur
export async function updateUser(id, changes) {
  const { data } = await http.patch(`/users/${id}`, changes);
  return data.user;
}
