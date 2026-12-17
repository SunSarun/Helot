import { spawn } from 'node:child_process';
import process, { env } from 'node:process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const localApi = 'http://127.0.0.1:5000';
const apiDirectory = fileURLToPath(new URL('../../core-system/', import.meta.url));

async function healthy() {
  try {
    const response = await fetch(`${localApi}/api/health`, { signal: AbortSignal.timeout(600) });
    return response.ok && (await response.json()).service === 'shalom-crm';
  } catch {
    return false;
  }
}

export function localCrmApi() {
  const start = async (server) => {
    if (env.VITE_API_TARGET || await healthy()) return;
    const child = spawn(env.SHALOM_PYTHON || 'python3', ['-m', 'api'], {
      cwd: apiDirectory,
      env: { ...env, HOST: '127.0.0.1', PORT: '5000' },
      stdio: ['ignore', 'inherit', 'inherit'],
    });
    let failed = false;
    const stop = () => {
      if (child.exitCode === null && !child.signalCode) child.kill();
    };
    // Keep the child across Vite configuration reloads within the same process.
    child.unref();
    process.once('exit', stop);
    child.once('close', () => process.off('exit', stop));
    child.once('error', (error) => {
      failed = true;
      server.config.logger.warn(`Could not start the CRM API: ${error.message}`);
    });

    for (let attempt = 0; attempt < 25 && !failed; attempt += 1) {
      if (await healthy()) return;
      if (child.exitCode !== null) break;
      await delay(150);
    }
    if (!await healthy()) {
      server.config.logger.warn('The CRM API is unavailable on port 5000. Check the API log or set VITE_API_TARGET.');
    }
  };

  return { name: 'shalom-local-api', configureServer: start, configurePreviewServer: start };
}
