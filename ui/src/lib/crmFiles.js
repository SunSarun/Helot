import { assertChangesAllowed } from './workspaceApi';

const API_BASE = import.meta.env.VITE_API_BASE || '/api';
export const MAX_UPLOAD_BYTES = 1024 ** 3;
// Inline previews fetch the whole file, so very large "images" are only offered as downloads.
export const MAX_PREVIEW_BYTES = 25 * 1024 * 1024;

// Streams one file to POST /api/uploads (up to 1 GB) and reports progress from 0 to 1.
// The server returns an upload ID that a document or message request then attaches.
export function uploadFile(file, onProgress) {
  try {
    assertChangesAllowed();
  } catch (error) {
    return Promise.reject(error);
  }
  if (!file.size || file.size > MAX_UPLOAD_BYTES) {
    return Promise.reject(new Error('Choose a file between 1 byte and 1 GB.'));
  }
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', `${API_BASE}/uploads`);
    request.setRequestHeader('Content-Type', 'application/octet-stream');
    request.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    request.responseType = 'json';
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    request.onload = () => {
      if (request.status === 201 && request.response?.uploadId) {
        resolve(request.response);
        return;
      }
      const error = new Error(request.response?.error
        || (request.status === 413 ? 'Files must be between 1 byte and 1 GB.' : 'The file could not be uploaded. Try again.'));
      error.status = request.status;
      reject(error);
    };
    request.onerror = () => reject(new TypeError('The workspace is unavailable. Try again shortly.'));
    request.send(file);
  });
}

// A request field set for a picked file: the upload ID after the file has been streamed.
export async function filePayload(file, onProgress) {
  if (!file) return {};
  const { uploadId } = await uploadFile(file, onProgress);
  return { uploadId };
}

// Small files that live in the database (profile pictures) are still sent as base64.
export async function inlineFilePayload(file) {
  if (!file) return {};
  if (!file.size || file.size > 10 * 1024 * 1024) {
    throw new Error('Choose a file between 1 byte and 10 MB.');
  }
  const fileData = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('The selected file could not be read.'));
    reader.readAsDataURL(file);
  });
  return { fileName: file.name, fileData };
}

// Downloads go straight to the browser's download manager, so a 1 GB file is never held in memory.
// The API always answers with Content-Disposition: attachment.
export function downloadFile(path) {
  const anchor = document.createElement('a');
  anchor.href = `${API_BASE}${path}`;
  anchor.rel = 'noopener';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}

// Images a browser can show inline. SVG is left out because it can carry scripts.
const IMAGE_EXTENSION = /\.(png|jpe?g|gif|webp|bmp|avif)$/i;

export function looksLikeImage(fileName) {
  return IMAGE_EXTENSION.test(fileName || '');
}

function startsWith(bytes, signature, offset = 0) {
  return signature.every((value, index) => bytes[offset + index] === value);
}

const ascii = (text) => [...text].map((character) => character.charCodeAt(0));

// The type comes from the file's own bytes, not its name, so a renamed file is never shown as an image.
function sniffImage(bytes) {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, ascii('GIF87a')) || startsWith(bytes, ascii('GIF89a'))) return 'image/gif';
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'image/webp';
  if (startsWith(bytes, ascii('BM'))) return 'image/bmp';
  if (startsWith(bytes, ascii('ftyp'), 4) && (startsWith(bytes, ascii('avif'), 8) || startsWith(bytes, ascii('avis'), 8))) return 'image/avif';
  return '';
}

// Loads an attachment for an inline preview. Returns null when the bytes are not a supported image.
export async function imageBlob(path) {
  const response = await fetch(`${API_BASE}${path}`, { credentials: 'same-origin' });
  if (!response.ok) throw new Error('The image could not be shown.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  const type = sniffImage(bytes);
  return type ? new Blob([bytes], { type }) : null;
}
