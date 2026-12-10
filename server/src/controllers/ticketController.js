import * as ticketService from '../services/ticketService.js';

// GET /api/tickets?status=&priority=&category=&assignedTo=&createdBy=&sla=&q=&sort=&page=&limit= → 200 { tickets, pagination, counts }
export async function list(req, res) {
  const { status, priority, category, assignedTo, createdBy, sla, q, sort, page, limit } =
    req.query;
  res.json(
    await ticketService.listTickets(
      { status, priority, category, assignedTo, createdBy, sla, q, sort, page, limit },
      req.user,
    ),
  );
}

// POST /api/tickets → 201 { ticket }
export async function create(req, res) {
  const ticket = await ticketService.createTicket(req.body, req.user);
  res.status(201).location(`/api/tickets/${ticket._id}`).json({ ticket });
}

// GET /api/tickets/:id → 200 { ticket, people }
export async function getOne(req, res) {
  res.json(await ticketService.getTicket(req.params.id, req.user));
}
