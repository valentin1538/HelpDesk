import { Router } from 'express';
import * as controller from '../controllers/staffController.js';
import { authenticate, requireRole } from '../middlewares/auth.js';

/**
 * US11 — Membres actifs du support, montée sur /api/staff.
 * Réservée au support : un collaborateur n'a pas à connaître l'équipe ni sa charge.
 * (La gestion des comptes par l'admin est une autre route : /api/users, US14.)
 */
const router = Router();

router.get('/', authenticate, requireRole('technician', 'admin'), controller.list);

export default router;
