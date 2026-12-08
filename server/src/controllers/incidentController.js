import * as incidents from '../services/incidentService.js';
import * as workflow from '../services/ticketWorkflowService.js';

// GET /api/incidents/similar?title=&category= → 200 { incidents }   (US22, pendant la saisie)
export async function similar(req, res) {
  const results = await incidents.findSimilar(req.query, req.user);
  res.json({ incidents: results });
}

// GET /api/incidents/active → 200 { incidents }   (US22, bandeau — tous les utilisateurs)
export async function active(req, res) {
  res.json({ incidents: await incidents.listActiveIncidents(req.user) });
}

// GET /api/incidents → 200 { incidents, threshold }   (US22, support — incidents groupés)
export async function list(req, res) {
  res.json(await incidents.listMassIncidents());
}

// POST /api/tickets/:id/impacted → 200 { ticket }   (US22, « Je suis aussi impacté »)
export async function join(req, res) {
  const ticket = await incidents.joinIncident(req.params.id, req.user);
  res.json({ ticket });
}

// POST /api/tickets/:id/incident { message? } → 200 { ticket }   (US22, support)
export async function declare(req, res) {
  const ticket = await workflow.declareIncident(req.params.id, req.body?.message, req.user);
  res.json({ ticket });
}

// DELETE /api/tickets/:id/incident → 200 { ticket }   (US22, support)
export async function end(req, res) {
  const ticket = await workflow.endIncident(req.params.id, req.user);
  res.json({ ticket });
}
