import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import mongoose from 'mongoose';
import { ATTACHMENTS_PER_TICKET } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { findTicketForUser, isStaff, populateTicket } from './ticketAccess.js';
import { saveAndBroadcast } from './ticketWorkflowService.js';

/**
 * US17 — Pièces jointes (captures d'écran).
 * Fichiers dans GridFS (bucket « attachments ») : rien à monter dans Docker, sauvegardés avec la base,
 * et fonctionne tel quel sur MongoDB Atlas. Les métadonnées sont imbriquées dans le ticket.
 */
const bucket = () =>
  new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'attachments' });

/**
 * Type réel du fichier, lu dans ses premiers octets (« nombre magique ») : un fichier renommé en
 * .png ou envoyé avec un faux Content-Type est refusé. null si ce n'est pas une image acceptée.
 */
export function detectImageType(buffer) {
  const starts = (...bytes) => bytes.every((b, i) => buffer[i] === b);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (
    buffer
      .subarray(0, 6)
      .toString('ascii')
      .match(/^GIF8[79]a$/)
  )
    return 'image/gif';
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

/** Nom affichable et sûr : sans chemin ni caractères de contrôle, 255 caractères au plus. */
function cleanName(original, type) {
  const base = (original || '')
    .split(/[\\/]/)
    .pop()
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f"]/g, '')
    .trim();
  return (base || `capture.${type.split('/')[1]}`).slice(0, 255);
}

/** Ajout : le demandeur sur son ticket, ou le support ; jamais sur un ticket fermé. */
export async function addAttachment(ticketId, file, actor) {
  const ticket = await findTicketForUser(ticketId, actor); // rattachés (lecture seule) : refusés
  if (!isStaff(actor) && !ticket.createdBy.equals(actor._id)) {
    throw AppError.forbidden('Seul le demandeur ou le support peut joindre un fichier');
  }
  if (ticket.status === 'closed') {
    throw new AppError(409, 'TICKET_CLOSED', 'Un ticket fermé ne reçoit plus de pièce jointe');
  }
  if (!file) {
    throw AppError.badRequest('Aucun fichier reçu', { file: 'Choisissez une image' });
  }
  if (ticket.attachments.length >= ATTACHMENTS_PER_TICKET) {
    throw new AppError(
      409,
      'ATTACHMENT_LIMIT',
      `${ATTACHMENTS_PER_TICKET} pièces jointes au plus par ticket`,
    );
  }
  const contentType = detectImageType(file.buffer);
  if (!contentType) {
    throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'Format non accepté', {
      file: 'Image PNG, JPEG, WebP ou GIF uniquement',
    });
  }

  const _id = new mongoose.Types.ObjectId();
  const filename = cleanName(file.originalname, contentType);
  await pipeline(
    Readable.from(file.buffer),
    bucket().openUploadStreamWithId(_id, filename, {
      metadata: { ticket: ticket._id, contentType },
    }),
  );

  const at = new Date();
  ticket.attachments.push({
    _id,
    filename,
    contentType,
    size: file.size,
    uploadedBy: actor._id,
    at,
  });
  ticket.history.push({ action: 'attachment_added', to: filename, by: actor._id, at });
  try {
    return await saveAndBroadcast(ticket);
  } catch (err) {
    await bucket()
      .delete(_id)
      .catch(() => {}); // pas de fichier orphelin si l'enregistrement échoue
    throw err;
  }
}

/** Lecture : toute personne qui voit le ticket (rattachés compris). */
export async function openAttachment(ticketId, attachmentId, user) {
  const ticket = await findTicketForUser(ticketId, user, { readOnly: true });
  const attachment = ticket.attachments.id(attachmentId);
  if (!attachment) throw AppError.notFound('Pièce jointe introuvable');
  return { attachment, stream: bucket().openDownloadStream(attachment._id) };
}

/** Suppression : la personne qui l'a jointe, ou un admin ; jamais sur un ticket fermé. */
export async function removeAttachment(ticketId, attachmentId, actor) {
  const ticket = await findTicketForUser(ticketId, actor);
  const attachment = ticket.attachments.id(attachmentId);
  if (!attachment) throw AppError.notFound('Pièce jointe introuvable');
  if (!attachment.uploadedBy.equals(actor._id) && actor.role !== 'admin') {
    throw AppError.forbidden('Seule la personne qui a joint le fichier peut le retirer');
  }
  if (ticket.status === 'closed') {
    throw new AppError(409, 'TICKET_CLOSED', 'Un ticket fermé ne peut plus être modifié');
  }
  const { _id, filename } = attachment;
  attachment.deleteOne();
  ticket.history.push({
    action: 'attachment_removed',
    from: filename,
    by: actor._id,
    at: new Date(),
  });
  await saveAndBroadcast(ticket);
  await bucket()
    .delete(_id)
    .catch(() => {}); // déjà absent : rien à faire
  return populateTicket(ticket);
}
