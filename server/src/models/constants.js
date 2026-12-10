/**
 * Valeurs de référence du domaine.
 * Elles remplacent les tables ROLE, CATEGORIE, PRIORITE et STATUT du MLD
 * (cf. dossier technique §3.5) : listes fixes, validées par les enums Mongoose.
 */

export const ROLES = Object.freeze(['user', 'technician', 'admin']);
export const STAFF_ROLES = Object.freeze(['technician', 'admin']);

export const CATEGORIES = Object.freeze(['hardware', 'software', 'network', 'access', 'other']);

export const PRIORITIES = Object.freeze(['low', 'medium', 'high', 'critical']);
/** Rang dénormalisé dans le ticket pour trier par urgence (tri alphabétique faux). */
export const PRIORITY_RANK = Object.freeze({ low: 1, medium: 2, high: 3, critical: 4 });

export const STATUSES = Object.freeze([
  'open',
  'in_progress',
  'waiting_user',
  'resolved',
  'closed',
]);

/** RG3 — transitions de statut autorisées. */
export const STATUS_TRANSITIONS = Object.freeze({
  open: ['in_progress'],
  in_progress: ['waiting_user', 'resolved'],
  waiting_user: ['in_progress'],
  resolved: ['closed', 'in_progress'],
  closed: [],
});

export const HISTORY_ACTIONS = Object.freeze([
  'created',
  'status_changed',
  'priority_changed',
  'assigned',
  'incident_declared', // US22 — incident de masse annoncé à tous
  'incident_ended',
  'satisfaction_rated', // US19 — note du demandeur après la clôture
  'attachment_added', // US17 — capture jointe
  'attachment_removed',
]);

export const NOTIFICATION_TYPES = Object.freeze([
  'ticket_created',
  'ticket_assigned',
  'status_changed',
  'new_comment',
  'incident_declared', // US22 — personnes concernées par un incident de masse
  'satisfaction_rated', // US19 — le technicien assigné reçoit la note du demandeur
]);

/**
 * US18 — Délai cible de résolution par priorité (heures calendaires), suspendu pendant les statuts
 * où le support n'a pas la main. « À risque » : moins de 25 % du délai restant.
 */
export const SLA_TARGET_HOURS = Object.freeze({ critical: 4, high: 8, medium: 24, low: 72 });
export const SLA_PAUSED_STATUSES = Object.freeze(['waiting_user', 'resolved', 'closed']);
export const SLA_AT_RISK_RATIO = 0.25;
/** Statuts où le chrono tourne : seuls ces tickets peuvent être « en retard ». */
export const SLA_RUNNING_STATUSES = Object.freeze(['open', 'in_progress']);

/**
 * US17 — Pièces jointes : images uniquement (type vérifié sur le CONTENU du fichier, pas sur son
 * nom), 2 Mo au plus, 5 par ticket. SVG exclu : il peut contenir du script.
 */
export const ATTACHMENT_TYPES = Object.freeze([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);
export const ATTACHMENT_MAX_BYTES = 2 * 1024 * 1024;
export const ATTACHMENTS_PER_TICKET = 5;

/** US19 — note de satisfaction : 1 (très insatisfait) à 5 (très satisfait). */
export const SATISFACTION_MIN = 1;
export const SATISFACTION_MAX = 5;

/** Statuts « à traiter » : ceux qui demandent encore une action du support. */
export const ACTIVE_STATUSES = Object.freeze(['open', 'in_progress', 'waiting_user']);

/**
 * US22 — nombre de signalements (demandeur + personnes rattachées) à partir duquel
 * un ticket est présenté au support comme un incident de masse.
 */
export const MASS_INCIDENT_THRESHOLD = 3;
