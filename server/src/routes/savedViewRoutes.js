import { Router } from 'express';
import { body, param } from 'express-validator';
import * as controller from '../controllers/savedViewController.js';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';

/** Filtres enregistrés de l'utilisateur connecté (raccourcis de la barre latérale). */
const router = Router();
router.use(authenticate);

router.get('/', controller.list);
router.post(
  '/',
  body('name')
    .custom((v) => typeof v === 'string' && v.trim().length >= 1 && v.trim().length <= 40)
    .withMessage('Le nom est requis (40 caractères au plus)'),
  body('path')
    .custom((v) => typeof v === 'string' && v.length <= 300)
    .withMessage('Adresse de liste invalide'),
  validate,
  controller.create,
);
router.delete(
  '/:id',
  param('id').isMongoId().withMessage('Identifiant invalide'),
  validate,
  controller.remove,
);

export default router;
