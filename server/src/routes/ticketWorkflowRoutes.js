import { Router } from 'express';
import { body, param } from 'express-validator';
import * as controller from '../controllers/ticketWorkflowController.js';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { PRIORITIES, SATISFACTION_MAX, SATISFACTION_MIN, STATUSES } from '../models/index.js';

/**
 * US05 — cycle de vie d'un ticket (+ US12 : priorité). Monté sur /api/tickets, dans un fichier à part
 * des routes CRUD (US02, US04) pour que chacun travaille sans conflit Git.
 * Les règles de rôle (RG2, RG4…) sont dans le service, car elles dépendent du ticket.
 */
const router = Router();

const idRule = param('id').isMongoId().withMessage('Identifiant de ticket invalide');

router.patch(
  '/:id/status',
  authenticate,
  idRule,
  body('status')
    .isIn(STATUSES)
    .withMessage(`Statut invalide (valeurs possibles : ${STATUSES.join(', ')})`),
  body('resolution')
    .optional({ values: 'null' })
    .custom((v) => typeof v === 'string' && v.length <= 2000)
    .withMessage('La note de résolution ne doit pas dépasser 2000 caractères'),
  validate,
  controller.changeStatus,
);

router.patch(
  '/:id/assign',
  authenticate,
  idRule,
  body('assignedTo')
    .exists()
    .withMessage('assignedTo est requis (identifiant, "me" ou null)')
    .custom((v) => v === null || v === 'me' || /^[a-f\d]{24}$/i.test(v))
    .withMessage('assignedTo doit être un identifiant, "me" ou null'),
  validate,
  controller.assign,
);

// US12 — changement de priorité par le support
router.patch(
  '/:id/priority',
  authenticate,
  idRule,
  body('priority')
    .custom((v) => typeof v === 'string' && PRIORITIES.includes(v))
    .withMessage(`Priorité invalide (valeurs possibles : ${PRIORITIES.join(', ')})`),
  validate,
  controller.changePriority,
);

// US19 — note de satisfaction du demandeur (ticket fermé, une seule fois)
router.post(
  '/:id/satisfaction',
  authenticate,
  idRule,
  body('rating')
    .custom((v) => Number.isInteger(v) && v >= SATISFACTION_MIN && v <= SATISFACTION_MAX)
    .withMessage(`La note doit être un entier de ${SATISFACTION_MIN} à ${SATISFACTION_MAX}`),
  body('comment')
    .optional({ values: 'null' })
    .custom((v) => typeof v === 'string' && v.length <= 500)
    .withMessage('Le commentaire ne doit pas dépasser 500 caractères'),
  validate,
  controller.rate,
);

export default router;
