import http from './http.js';

/** Filtres enregistrés de l'utilisateur connecté (raccourcis de la barre latérale). */

// GET /api/me/views → [{ _id, name, path, createdAt }]
export async function listViews() {
  const { data } = await http.get('/me/views');
  return data.views;
}

// POST /api/me/views { name, path } → { view }
export async function createView(name, path) {
  const { data } = await http.post('/me/views', { name, path });
  return data.view;
}

// DELETE /api/me/views/:id → 204
export async function deleteView(id) {
  await http.delete(`/me/views/${id}`);
}
