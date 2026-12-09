import * as workflow from '../services/ticketWorkflowService.js';

// PATCH /api/tickets/:id/status  { status, resolution? } → 200 { ticket }   (resolution requise pour « resolved »)
export async function changeStatus(req, res) {
  const { status, resolution } = req.body;
  const ticket = await workflow.changeStatus(req.params.id, status, req.user, { resolution });
  res.json({ ticket });
}

// PATCH /api/tickets/:id/assign  { assignedTo: <userId> | 'me' | null } → 200 { ticket }
export async function assign(req, res) {
  const ticket = await workflow.assignTicket(req.params.id, req.body.assignedTo, req.user);
  res.json({ ticket });
}

// POST /api/tickets/:id/satisfaction  { rating, comment? } → 200 { ticket }   (US19)
export async function rate(req, res) {
  const { rating, comment } = req.body;
  const ticket = await workflow.rateTicket(req.params.id, { rating, comment }, req.user);
  res.json({ ticket });
}

// PATCH /api/tickets/:id/priority  { priority } → 200 { ticket }   (US12)
export async function changePriority(req, res) {
  const ticket = await workflow.changePriority(req.params.id, req.body.priority, req.user);
  res.json({ ticket });
}
