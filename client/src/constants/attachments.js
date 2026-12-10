/** US17 — mêmes limites que le serveur (qui reste la référence et vérifie le contenu du fichier). */
export const ATTACHMENT_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif';
export const ATTACHMENT_MAX_BYTES = 2 * 1024 * 1024;
export const ATTACHMENTS_PER_TICKET = 5;

/** Message d'erreur pour un fichier refusé d'emblée, sinon null. */
export function checkAttachment(file) {
  if (!ATTACHMENT_ACCEPT.split(',').includes(file.type)) {
    return `« ${file.name} » : image PNG, JPEG, WebP ou GIF uniquement`;
  }
  if (file.size > ATTACHMENT_MAX_BYTES) return `« ${file.name} » : 2 Mo au plus`;
  return null;
}

/** Images collées (Ctrl/⌘ + V) : une capture d'écran se colle directement. */
export function pastedImages(event) {
  return [...(event.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
}

export function formatSize(bytes) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} Ko`
    : `${(bytes / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
}
