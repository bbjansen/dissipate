/**
 * Standalone build for the MAIN world fetch interceptor.
 *
 * crxjs beta.28 cannot inject MAIN world content scripts reliably — its loader
 * calls chrome.runtime.getURL() which is not available in the page's JS context.
 * We therefore build the interceptor separately as a self-contained IIFE and
 * inject it from the isolated-world bootstrap via a <script> tag pointing at
 * the web-accessible resource.
 *
 * Output: content-scripts/interceptor.js  (project root — crxjs scans here)
 * That file is a build artifact — it is .gitignored.
 */
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    lib: {
      entry: 'src/entry/content-scripts/x-interceptor.ts',
      name: 'DissipateInterceptor',
      formats: ['iife'],
    },
    outDir: 'content-scripts',
    emptyOutDir: false,
    target: 'es2022',
    minify: true,
    rollupOptions: {
      output: {
        entryFileNames: 'interceptor.js',
      },
    },
  },
});
