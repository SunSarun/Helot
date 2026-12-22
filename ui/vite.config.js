import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import tailwindcss from '@tailwindcss/vite';

// Settings live in the project-root .env with the rest of the stack (.env.example lists them). Vite reads only the
// VITE_ ones from it, and a value set in the shell wins. Docker builds have no .env, so the defaults apply there.
const envDir = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig(({ mode }) => {
  const { VITE_API_TARGET } = loadEnv(mode, envDir, 'VITE_');
  const proxy = {
    '/api': {
      target: VITE_API_TARGET || 'http://127.0.0.1:5001',
      changeOrigin: true,
    },
  };
  return {
    envDir,
    plugins: [react(), tailwindcss()],
    server: { proxy },
    preview: { proxy },
  };
});
