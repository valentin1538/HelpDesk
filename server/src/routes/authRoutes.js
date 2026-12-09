import { Router } from 'express';
import { body } from 'express-validator';
import rateLimit from 'express-rate-limit';
import * as authController from '../controllers/authController.js';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { AppError } from '../utils/AppError.js';

const router = Router();

/** Limite les tentatives (force brute sur les mots de passe, création de comptes en masse). */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res, next) => {
    next(
      new AppError(429, 'TOO_MANY_REQUESTS', 'Trop de tentatives, réessayez dans quelques minutes'),
    );
  },
});

/** Mot de passe oublié : compteur à part (n'épuise pas les tentatives de connexion), 10 / 15 min. */
const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res, next) => {
    next(
      new AppError(429, 'TOO_MANY_REQUESTS', 'Trop de demandes, réessayez dans quelques minutes'),
    );
  },
});

/** Règles d'un nouveau mot de passe (inscription, réinitialisation). */
const passwordRule = () =>
  body('password')
    .isString()
    .withMessage('Le mot de passe est requis')
    .isLength({ min: 8 })
    .withMessage('Le mot de passe doit contenir au moins 8 caractères')
    .matches(/[A-Za-z]/)
    .withMessage('Le mot de passe doit contenir au moins une lettre')
    .matches(/\d/)
    .withMessage('Le mot de passe doit contenir au moins un chiffre');

const registerRules = [
  body('firstName').trim().notEmpty().withMessage('Le prénom est requis').isLength({ max: 50 }),
  body('lastName').trim().notEmpty().withMessage('Le nom est requis').isLength({ max: 50 }),
  body('email').trim().isEmail().withMessage('Email invalide'),
  passwordRule(),
  body('department').optional().trim().isLength({ max: 80 }),
];

const loginRules = [
  body('email').trim().isEmail().withMessage('Email invalide'),
  body('password')
    .isString()
    .withMessage('Le mot de passe est requis')
    .notEmpty()
    .withMessage('Le mot de passe est requis'),
];

router.post('/register', authLimiter, registerRules, validate, authController.register);
router.post('/login', authLimiter, loginRules, validate, authController.login);
router.get('/me', authenticate, authController.me);
// Mot de passe oublié : lien par mail (valable 30 min, usage unique)
router.post(
  '/forgot-password',
  resetLimiter,
  body('email').trim().isEmail().withMessage('Email invalide'),
  validate,
  authController.forgotPassword,
);
router.post(
  '/reset-password',
  resetLimiter,
  body('token')
    .custom((v) => typeof v === 'string' && /^[\w-]{20,100}$/.test(v))
    .withMessage('Lien invalide'),
  passwordRule(),
  validate,
  authController.resetPassword,
);

export default router;
