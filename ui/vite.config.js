import { env } from 'node:process';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { localCrmApi } from './scripts/local-api.mjs';

const proxy = {
  '/api': {
    target: env.VITE_API_TARGET || 'http://127.0.0.1:5000',
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), localCrmApi()],
  server: { proxy },
  preview: { proxy },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'languages', test: /\/src\/locales\/[^/]+[.]json$/ }],
        },
      },
    },
  },
});
