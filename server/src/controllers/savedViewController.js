import * as views from '../services/savedViewService.js';

// GET /api/me/views → 200 { views }
export async function list(req, res) {
  res.json({ views: await views.listViews(req.user) });
}

// POST /api/me/views { name, path } → 201 { view }
export async function create(req, res) {
  res.status(201).json({ view: await views.createView(req.body, req.user) });
}

// DELETE /api/me/views/:id → 204
export async function remove(req, res) {
  await views.deleteView(req.params.id, req.user);
  res.status(204).end();
}
