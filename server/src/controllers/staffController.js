import * as staffService from '../services/staffService.js';

// GET /api/staff → 200 { staff: [{ _id, firstName, lastName, role, activeTickets }] }
export async function list(req, res) {
  res.json({ staff: await staffService.listStaff() });
}
