import { Router } from 'express';
import { param, query } from 'express-validator';
import * as controller from '../controllers/notificationController.js';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';

/**
 * US15 — Centre de notifications, monté sur /api/notifications.
 * Tout utilisateur connecté, mais uniquement SES notifications (filtre recipient dans le service).
 */
const router = Router();

const listRules = [
  query('status')
    .optional()
    .custom((value) => typeof value === 'string' && ['unread', 'all'].includes(value))
    .withMessage('status : « unread » ou « all »'),
  query('page').optional().isInt({ min: 1 }).withMessage('page doit être un entier ≥ 1'),
  query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('limit entre 1 et 50'),
];

router.get('/', authenticate, listRules, validate, controller.list);

// Déclarée avant /:id/read : « read-all » n'est pas un identifiant
router.patch('/read-all', authenticate, controller.markAllRead);

router.patch(
  '/:id/read',
  authenticate,
  param('id').isMongoId().withMessage('Identifiant de notification invalide'),
  validate,
  controller.markRead,
);

export default router;
