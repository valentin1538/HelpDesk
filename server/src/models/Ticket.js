import mongoose from 'mongoose';
import { Counter } from './Counter.js';
import { computeSla, slaState } from './sla.js';
import { CATEGORIES, HISTORY_ACTIONS, PRIORITIES, PRIORITY_RANK, STATUSES } from './constants.js';

const { ObjectId } = mongoose.Schema.Types;

/**
 * Entrée d'historique — ex-table ACTION_HISTORIQUE, IMBRIQUÉE dans le ticket :
 * relation bornée, toujours lue avec le ticket, mise à jour dans la même écriture que le statut (RG5).
 */
const historySchema = new mongoose.Schema(
  {
    action: { type: String, enum: HISTORY_ACTIONS, required: true },
    from: { type: String, default: null },
    to: { type: String, default: null },
    by: { type: ObjectId, ref: 'User', required: true },
    at: { type: Date, default: Date.now },
    // RG11 — note de résolution, conservée dans l'historique (passage à « résolu »)
    note: { type: String, maxlength: 2000 },
  },
  { _id: false },
);

/**
 * US17 — pièce jointe : métadonnées imbriquées dans le ticket (bornées à 5, lues avec lui) ;
 * le fichier lui-même est dans GridFS (bucket « attachments »), avec le MÊME _id.
 */
const attachmentSchema = new mongoose.Schema({
  filename: { type: String, required: true, maxlength: 255 },
  contentType: { type: String, required: true },
  size: { type: Number, required: true },
  uploadedBy: { type: ObjectId, ref: 'User', required: true },
  at: { type: Date, required: true },
});

/**
 * US22 — personne rattachée au ticket (« Je suis aussi impacté ») au lieu de créer un doublon.
 * Imbriquée : relation bornée par la taille de l'entreprise, toujours lue avec le ticket,
 * ajoutée par une écriture atomique ($push + $inc impactCount).
 */
const impactedSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

/** US22 — incident de masse annoncé par le support (bandeau chez tous les utilisateurs). */
const incidentSchema = new mongoose.Schema(
  {
    declaredAt: { type: Date, required: true },
    declaredBy: { type: ObjectId, ref: 'User', required: true },
    message: { type: String, trim: true, maxlength: 300, default: '' },
    endedAt: { type: Date, default: null },
  },
  { _id: false },
);

const ticketSchema = new mongoose.Schema(
  {
    // Numéro lisible, attribué automatiquement via Counter (voir hook pre('validate'))
    number: { type: Number, unique: true },
    title: {
      type: String,
      required: [true, 'Le titre est requis'],
      trim: true,
      minlength: [5, 'Le titre doit contenir au moins 5 caractères'],
      maxlength: [120, 'Le titre ne doit pas dépasser 120 caractères'],
    },
    description: {
      type: String,
      required: [true, 'La description est requise'],
      trim: true,
      maxlength: [5000, 'La description ne doit pas dépasser 5000 caractères'],
    },
    // Ex-tables CATEGORIE / PRIORITE / STATUT : valeurs énumérées
    category: {
      type: String,
      required: [true, 'La catégorie est requise'],
      enum: { values: CATEGORIES, message: 'Catégorie invalide : {VALUE}' },
    },
    priority: {
      type: String,
      enum: { values: PRIORITIES, message: 'Priorité invalide : {VALUE}' },
      default: 'medium',
    },
    // Dénormalisé : calculé côté serveur à partir de priority, sert au tri par urgence
    priorityRank: { type: Number, min: 1, max: 4 },
    status: {
      type: String,
      enum: { values: STATUSES, message: 'Statut invalide : {VALUE}' },
      default: 'open',
    },
    createdBy: { type: ObjectId, ref: 'User', required: true },
    assignedTo: { type: ObjectId, ref: 'User', default: null },
    // RG11 — résolution courante (ce qui a été fait), affichée au demandeur ; null si non résolu
    resolution: {
      type: new mongoose.Schema(
        {
          note: { type: String, required: true, maxlength: 2000 },
          by: { type: ObjectId, ref: 'User', required: true },
          at: { type: Date, required: true },
        },
        { _id: false },
      ),
      default: null,
    },
    history: { type: [historySchema], default: [] },
    // US17 — captures jointes (fichiers dans GridFS)
    attachments: { type: [attachmentSchema], default: [] },
    // US22 — incident de masse
    impacted: { type: [impactedSchema], default: [] },
    // Dénormalisé (= impacted.length) : tri / filtre des incidents groupés et statistiques sans $size
    impactCount: { type: Number, default: 0, min: 0 },
    // US19 — note du demandeur après la clôture (une seule fois) ; absente tant qu'il n'a pas noté
    satisfaction: {
      type: new mongoose.Schema(
        {
          rating: { type: Number, required: true, min: 1, max: 5 },
          comment: { type: String, trim: true, maxlength: 500 },
          at: { type: Date, required: true },
        },
        { _id: false },
      ),
      default: undefined,
    },
    incident: { type: incidentSchema, default: null },
    // US18 — délai cible, recalculé à chaque enregistrement depuis l'historique (voir sla.js)
    sla: {
      type: new mongoose.Schema(
        {
          targetHours: Number,
          dueAt: Date,
          pausedMs: { type: Number, default: 0 },
          pausedSince: { type: Date, default: null },
          breached: { type: Boolean, default: null },
        },
        { _id: false },
      ),
      default: undefined,
    },
    // Dates dérivées, stockées pour simplifier les statistiques (délais de prise en charge / résolution)
    firstResponseAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    // Verrou optimiste : si deux personnes modifient le même ticket en même temps,
    // la seconde sauvegarde échoue (VersionError → 409) au lieu d'écraser la première.
    optimisticConcurrency: true,
    toJSON: {
      virtuals: true,
      transform(doc, ret) {
        delete ret.__v;
        delete ret.id;
        return ret;
      },
    },
  },
);

/** Référence affichée à l'utilisateur : HD-0042 */
ticketSchema.virtual('reference').get(function reference() {
  return this.number ? `HD-${String(this.number).padStart(4, '0')}` : undefined;
});

/** US18 — état du délai (en retard, à risque, en pause…), calculé à la lecture : il dépend de l'heure. */
ticketSchema.virtual('slaState').get(function getSlaState() {
  return slaState(this);
});

/** Avant validation : priorityRank toujours synchronisé avec priority (jamais fourni par le client). */
ticketSchema.pre('validate', function syncRank() {
  if (this.isModified('priority') || this.priorityRank == null) {
    this.priorityRank = PRIORITY_RANK[this.priority];
  }
});

/**
 * À la création, APRÈS validation (pre('save') s'exécute une fois les données validées) :
 * numéro attribué et entrée « created » ajoutée à l'historique.
 * Placé ici et non dans pre('validate') pour qu'un ticket invalide ne consomme pas de numéro
 * (pas de trous dans la numérotation HD-XXXX).
 */
ticketSchema.pre('save', async function assignNumber() {
  if (!this.isNew) return;
  if (this.number == null) this.number = await Counter.next('ticket');
  if (this.history.length === 0) {
    this.history.push({ action: 'created', to: this.status, by: this.createdBy });
  }
});

/** US18 — échéance recalculée à chaque enregistrement (statut, priorité, résolution). */
ticketSchema.pre('save', function syncSla() {
  this.sla = computeSla(this);
});

/**
 * Filet de sécurité si la priorité est modifiée par findOneAndUpdate / updateOne
 * (les services privilégient doc.save(), qui passe par le hook ci-dessus).
 */
ticketSchema.pre(['findOneAndUpdate', 'updateOne'], function syncPriorityRank() {
  const update = this.getUpdate() || {};
  const priority = update.priority ?? update.$set?.priority;
  if (priority && PRIORITY_RANK[priority]) {
    this.setUpdate({ ...update, $set: { ...update.$set, priorityRank: PRIORITY_RANK[priority] } });
  }
});

// Index : un par requête fréquente (dossier technique §3.8)
ticketSchema.index({ createdBy: 1, createdAt: -1 }); // « Mes tickets »
ticketSchema.index({ status: 1, priorityRank: -1, createdAt: 1 }); // file technicien
ticketSchema.index({ assignedTo: 1, status: 1 }); // tickets assignés, charge par technicien
// US10 — tableau de bord : tickets déclarés / résolus depuis une date (branches du $match des statistiques)
ticketSchema.index({ createdAt: -1 });
// Index complet (et non partiel « $type: date ») : le planificateur ne déduit pas qu'un
// { resolvedAt: { $gte: date } } entre dans un index partiel, et repasserait en COLLSCAN (vérifié par explain())
ticketSchema.index({ resolvedAt: -1 });

// US22 — « Mes tickets » d'un collaborateur rattaché à l'incident d'un autre (index multiclé)
ticketSchema.index({ 'impacted.user': 1 });
// US18 — tickets en retard : statut où le chrono tourne + échéance dépassée
ticketSchema.index({ status: 1, 'sla.dueAt': 1 });
// US22 — incidents similaires pendant la saisie : recherche plein texte (racinisation française,
// mots vides ignorés : « panne de la messagerie » trouve « Messagerie en panne »)
ticketSchema.index(
  { title: 'text', description: 'text' },
  { weights: { title: 3, description: 1 }, default_language: 'french', name: 'ticket_text' },
);

export const Ticket = mongoose.model('Ticket', ticketSchema);
