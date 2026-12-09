import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { signToken } from '../utils/jwt.js';
import { sendMail } from '../utils/mailer.js';

/** Hash de référence (même coût que les vrais) pour égaliser la durée d'un login sur email inconnu. */
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer', 12);

/**
 * Inscription : le rôle est TOUJOURS « user » (un champ role envoyé par le client est ignoré :
 * les rôles technician / admin sont attribués par un administrateur, US14).
 */
export async function register({ firstName, lastName, email, password, department }) {
  const user = await User.create({ firstName, lastName, email, password, department });
  return { token: signToken(user), user };
}

/**
 * Connexion. Le même message est renvoyé si l'email est inconnu ou le mot de passe faux :
 * on ne révèle pas quels emails ont un compte.
 */
export async function login({ email, password }) {
  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');

  // Email inconnu : on compare quand même à un hash factice pour que le temps de réponse
  // soit le même (sinon la différence de durée révélerait quels emails existent).
  const valid = user
    ? await user.comparePassword(password)
    : (await bcrypt.compare(password, DUMMY_HASH), false);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email ou mot de passe incorrect');
  }
  if (!user.isActive) {
    throw new AppError(403, 'ACCOUNT_DISABLED', 'Ce compte a été désactivé');
  }

  return { token: signToken(user), user };
}

/** Durée de validité d'un lien de réinitialisation. */
const RESET_TTL = 30 * 60 * 1000;
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const escapeHtml = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Mot de passe oublié — étape 1 : envoie un lien de réinitialisation (valable 30 min, un seul usage).
 * La réponse est la même que l'email ait un compte ou non (on ne révèle pas quels emails existent).
 * Seule l'empreinte du jeton est stockée : une fuite de la base ne donne aucun lien utilisable.
 */
export async function requestPasswordReset(email) {
  const user = await User.findOne({ email: email.toLowerCase().trim(), isActive: true });
  if (!user) return;

  const token = randomBytes(32).toString('base64url');
  user.passwordReset = { tokenHash: sha256(token), expiresAt: new Date(Date.now() + RESET_TTL) };
  await user.save();

  const link = `${env.clientUrl}/reset-password?token=${token}`;
  // Envoi sans attendre : la durée de la réponse ne dépend pas du serveur de mail
  sendMail({
    to: user.email,
    subject: 'Opale — réinitialiser votre mot de passe',
    text: `Bonjour ${user.firstName},\n\nPour choisir un nouveau mot de passe, ouvrez ce lien (valable 30 minutes) :\n${link}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.`,
    html: `<p>Bonjour ${escapeHtml(user.firstName)},</p><p>Pour choisir un nouveau mot de passe, cliquez sur le lien ci-dessous (valable 30 minutes) :</p><p><a href="${link}">Réinitialiser mon mot de passe</a></p><p>Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.</p>`,
  }).catch((err) => console.error('Envoi du mail de réinitialisation impossible :', err.message));
}

/**
 * Mot de passe oublié — étape 2 : nouveau mot de passe avec le jeton reçu par mail.
 * Le jeton est effacé (usage unique) et les sessions ouvertes ailleurs sont révoquées
 * (passwordChangedAt). L'utilisateur est connecté dans la foulée.
 */
export async function resetPassword({ token, password }) {
  const user = await User.findOne({
    'passwordReset.tokenHash': sha256(token),
    'passwordReset.expiresAt': { $gt: new Date() },
    isActive: true,
  });
  if (!user) {
    throw new AppError(
      400,
      'INVALID_RESET_TOKEN',
      'Lien invalide ou expiré : refaites une demande',
    );
  }
  user.password = password;
  user.passwordReset = undefined;
  user.passwordChangedAt = new Date(Math.floor(Date.now() / 1000) * 1000);
  await user.save();
  return { token: signToken(user), user };
}
