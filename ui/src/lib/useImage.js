import { useEffect, useState } from 'react';
import { imageBlob } from './crmFiles';

// A picture from the API at `path`, ready to show: { url, failed }. An empty path loads nothing.
export function useImage(path) {
  const [state, setState] = useState({ url: '', failed: false });
  useEffect(() => {
    if (!path) return undefined;
    let active = true;
    let url = '';
    imageBlob(path)
      .then((blob) => {
        if (!active) return;
        if (blob) url = URL.createObjectURL(blob);
        setState({ url, failed: !blob });
      })
      .catch(() => active && setState({ url: '', failed: true }));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);
  return state;
}
