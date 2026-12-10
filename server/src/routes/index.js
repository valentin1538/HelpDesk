import { Router } from 'express';
import { isDbConnected } from '../config/db.js';
import attachmentRoutes from './attachmentRoutes.js';
import authRoutes from './authRoutes.js';
import commentRoutes from './commentRoutes.js';
import { incidentsRouter, ticketIncidentRouter } from './incidentRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import savedViewRoutes from './savedViewRoutes.js';
import staffRoutes from './staffRoutes.js';
import statsRoutes from './statsRoutes.js';
import ticketRoutes from './ticketRoutes.js';
import ticketWorkflowRoutes from './ticketWorkflowRoutes.js';
import userRoutes from './userRoutes.js';

const router = Router();

// État de l'API et de la base (utilisé pour vérifier l'environnement et par Docker)
router.get('/health', (req, res) => {
  const db = isDbConnected() ? 'ok' : 'down';
  res.status(db === 'ok' ? 200 : 503).json({ api: 'ok', db, uptime: Math.round(process.uptime()) });
});

// Montage des routes métier — UNE ligne par US pour limiter les conflits Git :
router.use('/auth', authRoutes); // US01
router.use('/staff', staffRoutes); // US11 (GET / : membres actifs du support)
router.use('/tickets', ticketRoutes); // US02 (POST /), US03 / US04 (GET /), US05 (GET /:id)
router.use('/tickets', ticketWorkflowRoutes); // US05 (PATCH /:id/status, /:id/assign), US12 (/:id/priority)
router.use('/tickets/:id/comments', commentRoutes); // US06 (GET /, POST /)
router.use('/tickets', attachmentRoutes); // US17 (POST /:id/attachments, GET / DELETE /:id/attachments/:attachmentId)
router.use('/users', userRoutes); // US14 (admin : GET /, PATCH /:id)
router.use('/notifications', notificationRoutes); // US15 (GET /, PATCH /:id/read, /read-all)
router.use('/stats', statsRoutes); // US10 (GET /overview, admin)
router.use('/me/views', savedViewRoutes); // Sprint 5 — filtres enregistrés (GET, POST, DELETE /:id)
router.use('/incidents', incidentsRouter); // US22 (GET /similar, /active ; support : GET /)
router.use('/tickets', ticketIncidentRouter); // US22 (POST /:id/impacted ; support : POST, DELETE /:id/incident)

export default router;
