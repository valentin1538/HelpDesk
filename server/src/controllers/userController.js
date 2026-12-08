import * as userService from '../services/userService.js';

// GET /api/users?q=&role=&status=&page=&limit= → 200 { users, pagination }
export async function list(req, res) {
  const { q, role, status, page, limit } = req.query;
  res.json(await userService.listUsers({ q, role, status, page, limit }));
}

// PATCH /api/users/:id  { role?, isActive? } → 200 { user }
export async function update(req, res) {
  const { role, isActive } = req.body;
  const user = await userService.updateUser(req.params.id, { role, isActive }, req.user);
  res.json({ user });
}
