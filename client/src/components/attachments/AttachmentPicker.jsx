import { useRef } from 'react';
import { ImagePlus, X } from 'lucide-react';
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENTS_PER_TICKET,
  formatSize,
} from '../../constants/attachments.js';
import Button from '../ui/Button.jsx';

/**
 * US17 — Captures choisies AVANT la création du ticket (envoyées juste après sa création).
 * Le parent gère la liste et les erreurs (contrôle de type et de taille : checkAttachment).
 */
export default function AttachmentPicker({ files, onAdd, onRemove, error }) {
  const input = useRef(null);
  const full = files.length >= ATTACHMENTS_PER_TICKET;
  return (
    <div className="field">
      <span className="field-label">Captures d’écran (facultatif)</span>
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
            onAdd(event.target.files);
            event.target.value = '';
          }}
        />
        <Button
          variant="secondary"
          size="sm"
          icon={ImagePlus}
          disabled={full}
          onClick={() => input.current.click()}
        >
          Ajouter une capture
        </Button>
        <span className="text-secondary">
          ou collez-la (Ctrl/⌘ + V) · PNG, JPEG, WebP, GIF · 2 Mo · {files.length}/
          {ATTACHMENTS_PER_TICKET}
        </span>
      </div>
      {files.length > 0 && (
        <ul className="attachment-picked">
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`}>
              <span>
                {file.name} · {formatSize(file.size)}
              </span>
              <button
                type="button"
                onClick={() => onRemove(index)}
                aria-label={`Retirer ${file.name}`}
              >
                <X size={12} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
