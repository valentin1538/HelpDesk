import * as attachments from '../services/attachmentService.js';

// POST /api/tickets/:id/attachments  (multipart, champ « file ») → 201 { ticket }   (US17)
export async function upload(req, res) {
  const ticket = await attachments.addAttachment(req.params.id, req.file, req.user);
  res.status(201).json({ ticket });
}

// GET /api/tickets/:id/attachments/:attachmentId → l'image (US17)
export async function download(req, res) {
  const { attachment, stream } = await attachments.openAttachment(
    req.params.id,
    req.params.attachmentId,
    req.user,
  );
  res.set({
    'Content-Type': attachment.contentType,
    'Content-Length': attachment.size,
    'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(attachment.filename)}`,
    'Cache-Control': 'private, max-age=3600',
    // le fichier ne s'exécute jamais comme une page, même ouvert directement
    'Content-Security-Policy': "default-src 'none'",
  });
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

// DELETE /api/tickets/:id/attachments/:attachmentId → 200 { ticket } (US17)
export async function remove(req, res) {
  const ticket = await attachments.removeAttachment(
    req.params.id,
    req.params.attachmentId,
    req.user,
  );
  res.json({ ticket });
}
