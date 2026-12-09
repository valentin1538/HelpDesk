import { ACTIVE_STATUSES, STAFF_ROLES, Ticket, User } from '../models/index.js';
import { disconnectUser } from '../socket/index.js';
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
 * Garde-fous :
 *  - un admin ne peut pas se retirer ses propres droits ni se désactiver (SELF_LOCKOUT) ;
 *  - l'application garde au moins un administrateur actif (LAST_ADMIN). Défense en profondeur :
 *    l'auteur de la requête étant lui-même un admin actif, ce cas ne survient que si un autre
 *    administrateur a été modifié entre-temps ;
 *  - un membre du support qui a encore des tickets à traiter ne peut ni quitter le support ni être
 *    désactivé (HAS_ACTIVE_TICKETS) : ses tickets resteraient « pris en charge » sans personne pour
 *    agir. L'admin les réassigne d'abord (US11).
 * Après un changement de rôle ou d'état, les connexions temps réel du compte sont coupées :
 * à la reconnexion, le handshake recharge le compte (rooms selon le nouveau rôle, refus si désactivé).
 */
export async function updateUser(userId, { role, isActive, currentPassword }, actor) {
  const user = await User.findById(userId);
  if (!user) throw AppError.notFound('Utilisateur introuvable');

  // Nommer un administrateur donne tous les droits : l'admin confirme avec SON mot de passe
  // (session laissée ouverte, jeton volé → pas d'élévation de privilèges sans le mot de passe).
  if (role === 'admin' && user.role !== 'admin') {
    const self = await User.findById(actor._id).select('+password');
    const valid =
      typeof currentPassword === 'string' && (await self.comparePassword(currentPassword));
    if (!valid) {
      throw new AppError(
        403,
        'PASSWORD_CONFIRMATION_REQUIRED',
        'Confirmez avec votre mot de passe pour nommer un administrateur',
        { currentPassword: currentPassword ? 'Mot de passe incorrect' : 'Mot de passe requis' },
      );
    }
  }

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

  const leavesSupport =
    STAFF_ROLES.includes(user.role) &&
    ((role !== undefined && !STAFF_ROLES.includes(role)) || isActive === false);
  if (leavesSupport) {
    const activeTickets = await Ticket.countDocuments({
      assignedTo: user._id,
      status: { $in: ACTIVE_STATUSES },
    });
    if (activeTickets > 0) {
      throw new AppError(
        409,
        'HAS_ACTIVE_TICKETS',
        `${user.firstName} ${user.lastName} a encore ${activeTickets} ticket${activeTickets > 1 ? 's' : ''} à traiter : réassignez-les avant de modifier ce compte`,
        { activeTickets },
      );
    }
  }

  const changed =
    (role !== undefined && role !== user.role) ||
    (isActive !== undefined && isActive !== user.isActive);
  if (role !== undefined) user.role = role;
  if (isActive !== undefined) user.isActive = isActive;
  await user.save();
  if (changed) disconnectUser(user._id);
  return user;
}
