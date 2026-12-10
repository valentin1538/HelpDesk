import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { fetchAttachment } from '../../api/attachments.js';

/**
 * US17 — Image jointe : chargée avec le jeton (une balise <img> ne peut pas l'envoyer),
 * affichée via une URL locale libérée quand le composant disparaît.
 */
export default function AttachmentImage({ ticketId, attachment, className }) {
  const [state, setState] = useState({ url: null, failed: false });

  useEffect(() => {
    let url = null;
    let alive = true;
    fetchAttachment(ticketId, attachment._id)
      .then((blob) => {
        url = URL.createObjectURL(blob);
        if (alive) setState({ url, failed: false });
        else URL.revokeObjectURL(url);
      })
      .catch(() => alive && setState({ url: null, failed: true }));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [ticketId, attachment._id]);

  if (state.failed) {
    return (
      <span className={`attachment-placeholder ${className ?? ''}`}>
        <ImageOff size={20} aria-hidden="true" />
        <span className="sr-only">Image indisponible</span>
      </span>
    );
  }
  if (!state.url)
    return <span className={`attachment-placeholder is-loading ${className ?? ''}`} />;
  return <img src={state.url} alt={attachment.filename} className={className} />;
}
