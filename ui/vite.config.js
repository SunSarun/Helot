import { env } from 'node:process';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const proxy = {
  '/api': {
    target: env.VITE_API_TARGET || 'http://127.0.0.1:5001',
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
