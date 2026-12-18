import { useEffect, useState } from 'react';
import { requestWorkspace } from './workspaceApi';

export function useWorkspaceData(path) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({ path: null, version: -1, data: null, error: null });

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    requestWorkspace(path, 'GET', undefined, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ path, version, data, error: null });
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

  const currentPath = result.path === path;
  const loading = Boolean(path && (!currentPath || result.version !== version));
  return {
    data: currentPath ? result.data : null,
    error: currentPath && !loading ? result.error : null,
    loading,
    reload: () => setVersion((previous) => previous + 1),
  };
}
