import { User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

/** Échappe les caractères spéciaux d'une saisie avant de l'utiliser dans une expression régulière. */
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * US14 — Liste des comptes (administrateur).
 *   q      : recherche dans le prénom, le nom ou l'email
 *   role   : user | technician | admin
 *   status : active | inactive
 */
export async function listUsers({ q, role, status, page, limit } = {}) {
  const filter = {};
  if (role) filter.role = role;
  if (status) filter.isActive = status === 'active';
  if (q?.trim()) {
    const pattern = new RegExp(escapeRegex(q.trim()), 'i');
    filter.$or = [{ firstName: pattern }, { lastName: pattern }, { email: pattern }];
  }

  const currentPage = Math.max(1, Number.parseInt(page, 10) || 1);
  const pageSize = Math.min(MAX_LIMIT, Math.max(1, Number.parseInt(limit, 10) || DEFAULT_LIMIT));

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ lastName: 1, firstName: 1 })
      .skip((currentPage - 1) * pageSize)
      .limit(pageSize),
    User.countDocuments(filter),
  ]);

  return {
    users,
    pagination: {
      page: currentPage,
      limit: pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

/**
 * US14 — Modifier le rôle ou l'état d'un compte (administrateur).
 * On désactive plutôt que supprimer (RG8) : les tickets et commentaires gardent leurs références.
 * Garde-fous : un admin ne peut pas se retirer ses propres droits ni se désactiver,
 * et l'application garde toujours au moins un administrateur actif.
 */
export async function updateUser(userId, { role, isActive }, actor) {
  const user = await User.findById(userId);
  if (!user) throw AppError.notFound('Utilisateur introuvable');

  const losesAdmin = user.role === 'admin' && ((role && role !== 'admin') || isActive === false);

  if (losesAdmin && user._id.equals(actor._id)) {
    throw new AppError(
      409,
      'SELF_LOCKOUT',
      'Vous ne pouvez pas retirer vos propres droits d’administrateur ni désactiver votre compte',
    );
  }
  if (losesAdmin) {
    const activeAdmins = await User.countDocuments({ role: 'admin', isActive: true });
    if (activeAdmins <= 1) {
      throw new AppError(
        409,
        'LAST_ADMIN',
        'L’application doit garder au moins un administrateur actif',
      );
    }
  }

  if (role !== undefined) user.role = role;
  if (isActive !== undefined) user.isActive = isActive;
  await user.save();
  return user;
}
