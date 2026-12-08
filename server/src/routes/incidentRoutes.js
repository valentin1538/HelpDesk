import { Router } from 'express';
import { body, param, query } from 'express-validator';
import * as controller from '../controllers/incidentController.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { CATEGORIES, STAFF_ROLES } from '../models/index.js';

/**
 * US22 — Incident de masse.
 *  - incidentsRouter, monté sur /api/incidents : suggestions, bandeau, incidents groupés
 *  - ticketIncidentRouter, monté sur /api/tickets : rattachement, annonce et fin d'un incident
 */
export const incidentsRouter = Router();
export const ticketIncidentRouter = Router();

const isString = (min, max) => (v) =>
  typeof v === 'string' && v.trim().length >= min && v.length <= max;

incidentsRouter.get(
  '/similar',
  authenticate,
  query('title').custom(isString(3, 120)).withMessage('title est requis (3 à 120 caractères)'),
  query('category')
    .optional()
    .custom((v) => typeof v === 'string' && CATEGORIES.includes(v))
    .withMessage(`Catégorie invalide (valeurs possibles : ${CATEGORIES.join(', ')})`),
  validate,
  controller.similar,
);

incidentsRouter.get('/active', authenticate, controller.active);
incidentsRouter.get('/', authenticate, requireRole(...STAFF_ROLES), controller.list);

const idRule = param('id').isMongoId().withMessage('Identifiant de ticket invalide');

ticketIncidentRouter.post('/:id/impacted', authenticate, idRule, validate, controller.join);

ticketIncidentRouter.post(
  '/:id/incident',
  authenticate,
  requireRole(...STAFF_ROLES),
  idRule,
  body('message')
    .optional()
    .custom((v) => typeof v === 'string' && v.length <= 300)
    .withMessage('Le message ne doit pas dépasser 300 caractères'),
  validate,
  controller.declare,
);

ticketIncidentRouter.delete(
  '/:id/incident',
  authenticate,
  requireRole(...STAFF_ROLES),
  idRule,
  validate,
  controller.end,
);
