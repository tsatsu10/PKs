/**
 * Shared storage constants and path helper for PKS file attachments.
 * Single source of truth so ObjectDetail and any future file-using features (e.g. imports)
 * use the same bucket and path convention. Storage policies in Supabase must allow
 * (storage.foldername(name))[1] = (auth.uid())::text.
 */

/** Supabase Storage bucket name for user-uploaded files (PDF, DOCX, TXT) */
export const FILES_BUCKET = 'pks-files';

/** The bucket's file_size_limit (50 MiB, migration 20260927000006); larger files are refused before upload. */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

const ATTACHMENT_EXTENSIONS = ['pdf', 'docx', 'doc', 'txt'];
const ATTACHMENT_MIME_TYPES = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword', 'text/plain'];

/** The file picker's `accept`: the attachment types by extension and MIME type. */
export const ATTACHMENT_ACCEPT = [...ATTACHMENT_EXTENSIONS.map((e) => `.${e}`), ...ATTACHMENT_MIME_TYPES].join(',');

/**
 * Whether a file is an attachment type (PDF, DOCX, DOC, TXT), by extension or MIME type.
 * The picker's `accept` doesn't apply to dropped files, so attach checks this too.
 * @param {{ name: string, type: string }} file
 */
export function isAttachmentType(file) {
  const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
  return ATTACHMENT_EXTENSIONS.includes(ext) || ATTACHMENT_MIME_TYPES.includes(file.type);
}

/**
 * Storage path for a file: userId/fileId/safeFilename (one path per file for RLS).
 * @param {string} userId - auth user id
 * @param {string} fileId - files.id
 * @param {string} filename - original filename
 */
export function getStoragePath(userId, fileId, filename) {
  const safe = (filename || 'file').replace(/[/\\]/g, '_');
  return `${userId}/${fileId}/${safe}`;
}
