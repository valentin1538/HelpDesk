import { Router } from 'express';
import { param } from 'express-validator';
import multer from 'multer';
import * as controller from '../controllers/attachmentController.js';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { ATTACHMENT_MAX_BYTES } from '../models/index.js';
import { AppError } from '../utils/AppError.js';

/**
 * US17 — Pièces jointes d'un ticket. Monté sur /api/tickets.
 * Le fichier est lu EN MÉMOIRE (2 Mo au plus) : son type est vérifié sur son contenu avant
 * d'être écrit dans GridFS ; rien ne passe par le disque du serveur.
 */
const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: ATTACHMENT_MAX_BYTES, files: 1, fields: 0 },
});

/** Erreurs de multer → format d'erreur de l'API. */
function singleFile(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(
        new AppError(413, 'FILE_TOO_LARGE', 'Fichier trop lourd', { file: '2 Mo au plus' }),
      );
    }
    return next(AppError.badRequest('Envoi invalide : un seul fichier, champ « file »'));
  });
}

const ids = [
  param('id').isMongoId().withMessage('Identifiant de ticket invalide'),
  param('attachmentId').optional().isMongoId().withMessage('Identifiant de pièce jointe invalide'),
];

router.post('/:id/attachments', authenticate, ids, validate, singleFile, controller.upload);
router.get('/:id/attachments/:attachmentId', authenticate, ids, validate, controller.download);
router.delete('/:id/attachments/:attachmentId', authenticate, ids, validate, controller.remove);

export default router;
