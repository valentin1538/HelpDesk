import { Router } from 'express';
import { body, param, query } from 'express-validator';
import * as controller from '../controllers/userController.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { ROLES } from '../models/index.js';

/**
 * US14 — Gestion des comptes, montée sur /api/users. Réservée à l'administrateur.
 * (La liste des techniciens assignables d'US11 est une autre route : GET /api/staff.)
 */
const router = Router();

router.use(authenticate, requireRole('admin'));

router.get(
  '/',
  // Une seule valeur texte par filtre (un paramètre répété arrive en tableau → 400)
  query('q')
    .optional()
    .custom((value) => typeof value === 'string' && value.length <= 100)
    .withMessage('Recherche : un seul texte de 100 caractères maximum'),
  query('role')
    .optional()
    .custom((value) => typeof value === 'string' && ROLES.includes(value))
    .withMessage('Rôle inconnu'),
  query('status')
    .optional()
    .custom((value) => typeof value === 'string' && ['active', 'inactive'].includes(value))
    .withMessage('État inconnu'),
  query('page').optional().isInt({ min: 1 }).withMessage('page doit être un entier ≥ 1'),
  query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('limit entre 1 et 50'),
  validate,
  controller.list,
);

router.patch(
  '/:id',
  param('id').isMongoId().withMessage('Identifiant invalide'),
  body('role').optional().isIn(ROLES).withMessage('Rôle inconnu'),
  body('isActive')
    .optional()
    .custom((value) => typeof value === 'boolean')
    .withMessage('isActive doit être un booléen (true ou false)'),
  body()
    .custom((value) => value?.role !== undefined || value?.isActive !== undefined)
    .withMessage('Indiquez role et / ou isActive'),
  validate,
  controller.update,
);

export default router;
