import { User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { isStaff } from './ticketAccess.js';

export const MAX_SAVED_VIEWS = 12;

/**
 * Listes qui acceptent un filtre enregistré. Le support enregistre des vues de la file ;
 * tout le monde peut enregistrer une vue de « Mes tickets ».
 * Chemin interne uniquement (commence par « / », jamais « // » ni schéma) : aucun lien externe possible.
 */
const PATH = /^\/(queue|tickets)(\?[\w\-.~%&=+,]*)?$/;

export function isAllowedPath(path, user) {
  const match = PATH.exec(path);
  if (!match) return false;
  return match[1] === 'tickets' || isStaff(user);
}

async function load(user) {
  const found = await User.findById(user._id).select('+savedViews');
  if (!found) throw AppError.notFound('Compte introuvable');
  return found;
}

export async function listViews(user) {
  return (await load(user)).savedViews;
}

/** Ajoute un filtre (nom unique, sans tenir compte de la casse ; 12 au plus). */
export async function createView({ name, path }, user) {
  if (!isAllowedPath(path, user)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Adresse de liste non autorisée', {
      path: 'Seules la file du support et « Mes tickets » peuvent être enregistrées',
    });
  }
  const account = await load(user);
  const label = name.trim();
  if (account.savedViews.some((v) => v.name.toLowerCase() === label.toLowerCase())) {
    throw AppError.conflict('Un filtre porte déjà ce nom', 'VIEW_NAME_TAKEN');
  }
  if (account.savedViews.length >= MAX_SAVED_VIEWS) {
    throw AppError.conflict(
      `${MAX_SAVED_VIEWS} filtres au plus : supprimez-en un pour en ajouter`,
      'TOO_MANY_VIEWS',
    );
  }
  account.savedViews.push({ name: label, path });
  await account.save();
  return account.savedViews.at(-1);
}

export async function deleteView(viewId, user) {
  // Le filtre doit appartenir au compte (matchedCount : modifiedCount compte aussi updatedAt)
  const { matchedCount } = await User.updateOne(
    { _id: user._id, 'savedViews._id': viewId },
    { $pull: { savedViews: { _id: viewId } } },
  );
  if (!matchedCount) throw AppError.notFound('Filtre introuvable');
}
