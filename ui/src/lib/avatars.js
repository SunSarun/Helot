import { useEffect, useState } from 'react';
import { imageBlob } from './crmFiles';

// Pictures come from GET /api/photos/... as downloads. Each versioned path is fetched once
// per page load, checked to be an image, and shown from a blob URL shared by every avatar.
const loaded = new Map();

function load(path) {
  if (!loaded.has(path)) {
    loaded.set(path, imageBlob(path)
      .then((blob) => (blob ? URL.createObjectURL(blob) : null))
      .catch(() => {
        loaded.delete(path); // try again the next time an avatar asks for it
        return null;
      }));
  }
  return loaded.get(path);
}

export const isApiPicture = (src) => typeof src === 'string' && src.startsWith('/photos/');

// The URL an <img> can show: a data: URL as is, an API path once its bytes have loaded.
export function useAvatarSource(src) {
  const api = isApiPicture(src);
  const [result, setResult] = useState({ src: null, url: null });
  useEffect(() => {
    if (!api) return undefined;
    let live = true;
    load(src).then((url) => { if (live) setResult({ src, url }); });
    return () => { live = false; };
  }, [api, src]);
  if (!src) return null;
  return api ? (result.src === src ? result.url : null) : src;
}

export function initialsOf(name = '') {
  return name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || '?';
}
