import * as userService from '../services/userService.js';

// GET /api/users?q=&role=&status=&page=&limit= → 200 { users, pagination }
export async function list(req, res) {
  const { q, role, status, page, limit } = req.query;
  res.json(await userService.listUsers({ q, role, status, page, limit }));
}

// PATCH /api/users/:id  { role?, isActive?, currentPassword? } → 200 { user }
//   currentPassword : mot de passe de l'admin connecté, requis pour nommer un administrateur
export async function update(req, res) {
  const { role, isActive, currentPassword } = req.body;
  const user = await userService.updateUser(
    req.params.id,
    { role, isActive, currentPassword },
    req.user,
  );
  res.json({ user });
}
