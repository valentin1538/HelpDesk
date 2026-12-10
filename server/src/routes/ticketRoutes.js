import { Router } from 'express';
import { body, param, query } from 'express-validator';
import * as controller from '../controllers/ticketController.js';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { CATEGORIES, PRIORITIES, STATUSES } from '../models/index.js';

/**
 * Routes CRUD des tickets, montées sur /api/tickets.
 * (Le cycle de vie — statut, assignation — est dans ticketWorkflowRoutes.js, US05.)
 */
const router = Router();

const createRules = [
  body('title')
    .isString()
    .withMessage('Le titre est requis')
    .trim()
    .isLength({ min: 5, max: 120 })
    .withMessage('Le titre doit contenir entre 5 et 120 caractères'),
  body('description')
    .isString()
    .withMessage('La description est requise')
    .trim()
    .notEmpty()
    .withMessage('La description est requise')
    .isLength({ max: 5000 })
    .withMessage('La description ne doit pas dépasser 5000 caractères'),
  body('category').isIn(CATEGORIES).withMessage('Choisissez une catégorie'),
  body('priority').optional().isIn(PRIORITIES).withMessage('Priorité invalide'),
];

// Filtre de liste : une seule valeur texte, prise dans `allowed` (un paramètre répété arrive en tableau → 400)
const oneOf = (field, allowed, message) =>
  query(field)
    .optional()
    .custom((value) => typeof value === 'string' && allowed.includes(value))
    .withMessage(message);

const listRules = [
  query('status')
    .optional()
    .custom(
      (value) => typeof value === 'string' && value.split(',').every((s) => STATUSES.includes(s)),
    )
    .withMessage('Statut inconnu (plusieurs statuts : séparés par des virgules)'),
  oneOf('priority', PRIORITIES, 'Priorité inconnue'),
  oneOf('category', CATEGORIES, 'Catégorie inconnue'),
  query('assignedTo')
    .optional()
    .custom(
      (value) =>
        typeof value === 'string' &&
        (value === 'me' || value === 'none' || /^[a-f\d]{24}$/i.test(value)),
    )
    .withMessage('assignedTo : « me », « none » ou un identifiant'),
  oneOf('createdBy', ['me'], 'createdBy : « me » uniquement'),
  query('q')
    .optional()
    .custom((value) => typeof value === 'string' && value.length <= 100)
    .withMessage('Recherche : un seul texte de 100 caractères maximum'),
  oneOf('sort', ['recent', 'urgency'], 'Tri : recent ou urgency'),
  oneOf('sla', ['overdue'], 'sla : seule la valeur « overdue » est acceptée'), // US18
  query('page').optional().isInt({ min: 1 }).withMessage('page doit être un entier ≥ 1'),
  query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('limit entre 1 et 50'),
];

// US03 / US04 — liste des tickets (collaborateur : les siens, RG1 ; support : tous)
router.get('/', authenticate, listRules, validate, controller.list);

// US02 — déclarer un incident (tout utilisateur connecté)
router.post('/', authenticate, createRules, validate, controller.create);

// US05 — détail d'un ticket (RG1 appliquée dans le service : 404 si ticket d'un autre utilisateur)
router.get(
  '/:id',
  authenticate,
  param('id').isMongoId().withMessage('Identifiant de ticket invalide'),
  validate,
  controller.getOne,
);

export default router;
