import { useEffect, useRef, useState } from 'react';
import { CircleAlert, ImagePlus, Paperclip, X } from 'lucide-react';
import { deleteAttachment, uploadAttachment } from '../../api/attachments.js';
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENTS_PER_TICKET,
  checkAttachment,
  formatSize,
  pastedImages,
} from '../../constants/attachments.js';
import { isStaff } from '../../constants/workflow.js';
import { formatDateTime, fullName } from '../../utils/format.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import AttachmentImage from './AttachmentImage.jsx';

/**
 * US17 — Captures jointes au ticket.
 *  - tout le monde qui voit le ticket voit les images (miniatures, agrandies au clic)
 *  - le demandeur et le support en ajoutent (bouton ou Ctrl/⌘ + V), tant que le ticket n'est pas fermé
 *  - la personne qui a joint une image (ou un admin) peut la retirer
 */
export default function AttachmentsCard({ ticket, user, readOnly, onChange }) {
  const attachments = ticket.attachments ?? [];
  const open = ticket.status !== 'closed';
  const canAdd =
    open &&
    !readOnly &&
    (isStaff(user) || ticket.createdBy._id === user._id) &&
    attachments.length < ATTACHMENTS_PER_TICKET;
  const canRemove = (a) => open && (a.uploadedBy?._id === user._id || user.role === 'admin');

  const input = useRef(null);
  const dialog = useRef(null);
  const [zoomed, setZoomed] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  async function send(files) {
    setError(null);
    const room = ATTACHMENTS_PER_TICKET - attachments.length;
    const list = [...files].slice(0, room);
    const refused = list.map(checkAttachment).find(Boolean);
    if (refused) return setError(refused);
    if (files.length > room)
      setError(`${ATTACHMENTS_PER_TICKET} pièces jointes au plus par ticket`);
    setPending(true);
    try {
      for (const file of list) onChange(await uploadAttachment(ticket._id, file));
    } catch (err) {
      setError(err.details?.file ?? err.message);
    } finally {
      setPending(false);
    }
  }

  // Coller une capture d'écran n'importe où sur la page (sauf dans un champ : le texte y reste)
  useEffect(() => {
    if (!canAdd) return undefined;
    const onPaste = (event) => {
      const images = pastedImages(event);
      if (images.length === 0) return;
      event.preventDefault();
      send(images);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  });

  useEffect(() => {
    const el = dialog.current;
    if (zoomed && !el.open) el.showModal();
    if (!zoomed && el?.open) el.close();
  }, [zoomed]);

  async function remove(attachment) {
    setError(null);
    try {
      onChange(await deleteAttachment(ticket._id, attachment._id));
    } catch (err) {
      setError(err.message);
    }
  }

  if (attachments.length === 0 && !canAdd) return null;

  return (
    <Card
      title={`Pièces jointes${attachments.length ? ` (${attachments.length})` : ''}`}
      className="attachments-card"
    >
      {attachments.length > 0 && (
        <ul className="attachment-grid">
          {attachments.map((a) => (
            <li key={a._id} className="attachment">
              <button
                type="button"
                className="attachment-thumb"
                onClick={() => setZoomed(a)}
                aria-label={`Agrandir ${a.filename}`}
              >
                <AttachmentImage ticketId={ticket._id} attachment={a} />
              </button>
              <span className="attachment-name" title={a.filename}>
                {a.filename}
              </span>
              <span className="attachment-meta" title={formatDateTime(a.at)}>
                {formatSize(a.size)} · {fullName(a.uploadedBy)}
              </span>
              {canRemove(a) && (
                <button
                  type="button"
                  className="attachment-remove"
                  onClick={() => remove(a)}
                  aria-label={`Retirer ${a.filename}`}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canAdd && (
        <div className="attachment-add">
          <input
            ref={input}
            type="file"
            accept={ATTACHMENT_ACCEPT}
            multiple
            // caché (et non sr-only : les règles des formulaires lui redonneraient toute la largeur) ;
            // le bouton ci-dessous ouvre le sélecteur de fichiers
            hidden
            onChange={(event) => {
              send(event.target.files);
              event.target.value = '';
            }}
          />
          <Button
            variant="secondary"
            size="sm"
            icon={ImagePlus}
            loading={pending}
            onClick={() => input.current.click()}
          >
            Joindre une capture
          </Button>
          <span className="text-secondary">
            ou collez-la (Ctrl/⌘ + V) · PNG, JPEG, WebP, GIF · 2 Mo · {attachments.length}/
            {ATTACHMENTS_PER_TICKET}
          </span>
        </div>
      )}
      {error && (
        <p className="field-error" role="alert">
          <CircleAlert size={14} aria-hidden="true" />
          {error}
        </p>
      )}

      <dialog
        ref={dialog}
        className="dialog attachment-dialog"
        onClose={() => setZoomed(null)}
        onClick={(event) => event.target === dialog.current && setZoomed(null)}
        aria-label={zoomed?.filename}
      >
        {zoomed && (
          <>
            <div className="attachment-dialog-head">
              <Paperclip size={16} aria-hidden="true" />
              <span>{zoomed.filename}</span>
              <button
                type="button"
                className="attachment-dialog-close"
                onClick={() => setZoomed(null)}
                aria-label="Fermer"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <AttachmentImage ticketId={ticket._id} attachment={zoomed} />
          </>
        )}
      </dialog>
    </Card>
  );
}
