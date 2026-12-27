import { defineConfig } from 'vite';

/** Junta o servidor num arquivo só. As funções em /api apenas apontam para ele. */
export default defineConfig({ publicDir: false, build: { ssr: 'servidor/entrada.ts', outDir: 'servidor/pronto', emptyOutDir: true, target: 'node22', rollupOptions: { output: { entryFileNames: 'servidor.mjs' } } } });
