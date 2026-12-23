import { useEffect, useState } from 'react';
import { requestWorkspace } from './workspaceApi';

// The last answer for each address. A page opened again shows it at once and refreshes it meanwhile, so moving
// between pages does not flash "Loading…". It holds one session's data: CrmContext empties it on sign-in and sign-out.
const cache = new Map();
export function clearWorkspaceCache() {
  cache.clear();
}

// keepPrevious: while a new address loads for the first time, keep what the old one returned on screen (Files
// moving between folders keeps its places and list instead of blanking them).
// live: ask again whenever the person comes back to this browser tab.
export function useWorkspaceData(path, { keepPrevious = false, live = false } = {}) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({ path: null, version: -1, data: null, error: null });

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    requestWorkspace(path, 'GET', undefined, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        cache.set(path, data);
        setResult({ path, version, data, error: null });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setResult((previous) => ({
            path, version, data: previous.path === path ? previous.data : null, error,
          }));
        }
      });
    return () => controller.abort();
  }, [path, version]);

  useEffect(() => {
    if (!live) return undefined;
    const back = () => { if (!document.hidden) setVersion((previous) => previous + 1); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [live]);

  const currentPath = result.path === path;
  const loading = Boolean(path && (!currentPath || result.version !== version));
  const cached = path && !currentPath ? cache.get(path) : undefined;
  const previous = keepPrevious && path && !currentPath && cached === undefined ? result.data : null;
  return {
    data: currentPath ? result.data : cached ?? previous,
    // True while the data on screen is the previous address's (keepPrevious).
    stale: Boolean(previous),
    error: currentPath && !loading ? result.error : null,
    loading,
    reload: () => setVersion((previous) => previous + 1),
  };
}
