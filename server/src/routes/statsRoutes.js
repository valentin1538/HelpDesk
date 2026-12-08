import { Router } from 'express';
import { query } from 'express-validator';
import * as controller from '../controllers/statsController.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { PERIODS } from '../services/statsService.js';

/**
 * US10 — Statistiques, montées sur /api/stats. Réservées à l'administrateur (pilotage de l'activité).
 */
const router = Router();

router.use(authenticate, requireRole('admin'));

router.get(
  '/overview',
  query('period')
    .optional()
    .custom((value) => typeof value === 'string' && PERIODS.map(String).includes(value))
    .withMessage(`Période : ${PERIODS.join(', ')} (jours)`),
  validate,
  controller.overview,
);

export default router;
