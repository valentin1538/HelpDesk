import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

/**
 * Envoi d'emails (mot de passe oublié). En développement, Docker Compose fournit Mailpit :
 * un faux serveur SMTP qui garde les mails et les affiche sur http://localhost:8025.
 * Sans SMTP_URL, le mail est écrit dans la console du serveur (rien n'est envoyé).
 */
const transport = env.smtpUrl ? nodemailer.createTransport(env.smtpUrl) : null;

export async function sendMail({ to, subject, text, html }) {
  if (!transport) {
    console.info(`[mail non envoyé — SMTP_URL absent] À : ${to} — ${subject}\n${text}`);
    return;
  }
  await transport.sendMail({ from: env.mailFrom, to, subject, text, html });
}
