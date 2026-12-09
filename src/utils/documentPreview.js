const MIME_EXT = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-excel': 'xls',
};

export const dataUriToBlob = (dataUri, mimeType) => {
  // Accept "data:<mime>;base64,<data>" or plain base64
  const base64 = dataUri.includes(',') ? dataUri.split(',')[1] : dataUri;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

  // Prefer the type stored in the DB over the one in the data URI prefix
  const type =
    mimeType || dataUri.match(/^data:([^;,]+)/)?.[1] || 'application/octet-stream';
  return new Blob([bytes], { type });
};

export const buildFileName = (baseName, mimeType) => {
  const ext = MIME_EXT[mimeType];
  return ext ? `${baseName}.${ext}` : baseName;
};

export const downloadBlob = (blob, fileName = 'document') => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};

// Turns saved document content into a Blob. Accepts a Blob / File, a URL
// (http, blob:, or a path starting with "/"), a data URI, or plain base64.
export const toDocumentBlob = async (content, mimeType = '') => {
  if (content instanceof Blob) {
    return content.type || !mimeType ? content : new Blob([content], { type: mimeType });
  }

  if (typeof content !== 'string' || !content) {
    throw new Error('Document content is not available.');
  }

  if (/^(https?:|blob:|\/)/i.test(content)) {
    const response = await fetch(content);
    if (!response.ok) throw new Error('Unable to read the document content.');
    const blob = await response.blob();
    return mimeType && !blob.type ? new Blob([blob], { type: mimeType }) : blob;
  }

  return dataUriToBlob(content, mimeType);
};

const KIND_MIME = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
const IMAGE_MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
};

/**
 * Builds the `preview` object DocumentPreviewModal expects: { kind, blob, url, fileName }.
 * kind is 'download' for files the browser can't show (e.g. old .doc): download those instead.
 * When the saved type is missing or generic, the file extension decides, and the blob gets
 * the right type (a PDF typed "application/octet-stream" would download instead of showing).
 * Revoke preview.url when the preview closes.
 */
export const buildDocumentPreview = (blob, baseName = 'document') => {
  const fileName = /\.[a-z0-9]{2,5}$/i.test(baseName) ? baseName : buildFileName(baseName, blob.type);
  const extension = fileName.split('.').pop()?.toLowerCase();

  let kind = getPreviewKind(blob.type, fileName);
  if (kind === 'download' && IMAGE_MIME[extension]) kind = 'image';

  const fixedType = KIND_MIME[kind] || (kind === 'image' ? IMAGE_MIME[extension] : '');
  const typedBlob =
    fixedType && blob.type !== fixedType && !blob.type.startsWith('image/')
      ? new Blob([blob], { type: fixedType })
      : blob;

  return {
    kind,
    blob: typedBlob,
    url: kind === 'pdf' || kind === 'image' ? URL.createObjectURL(typedBlob) : null,
    fileName,
  };
};

export const getPreviewKind = (mimeType = '', fileName = '') => {
  const mime = mimeType.toLowerCase();
  const ext = fileName.split('.').pop()?.toLowerCase();

  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (mime.startsWith('image/')) return 'image';
  if (mime.includes('wordprocessingml') || ext === 'docx') return 'docx';
  if (
    mime.includes('spreadsheetml') ||
    mime === 'application/vnd.ms-excel' ||
    mime === 'text/csv' ||
    ['xlsx', 'xls', 'csv'].includes(ext)
  )
    return 'sheet';
  if (mime.startsWith('text/') || ['txt', 'log', 'json', 'md'].includes(ext)) return 'text';
  return 'download';
};