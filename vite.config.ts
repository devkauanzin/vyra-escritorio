import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const versao = Date.now().toString(36);

export default defineConfig({
  base: './',
  define: { __VERSAO__: JSON.stringify(versao) },
  plugins: [
    react(),
    {
      name: 'versao-do-service-worker',
      apply: 'build',
      closeBundle() {
        const sw = 'dist/sw.js';
        writeFileSync(sw, readFileSync(sw, 'utf8').replace('__VERSAO__', versao));
        writeFileSync('dist/modelos/escritorio.gzip', gzipSync(readFileSync('dist/modelos/escritorio.bin'), { level: 9 }));
      },
    },
  ],
  build: { chunkSizeWarningLimit: 900 },
});
