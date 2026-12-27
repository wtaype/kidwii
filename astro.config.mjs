// @ts-check
import { defineConfig, passthroughImageService } from 'astro/config';
import { linkweb } from './src/wii.js';

export default defineConfig({
  devToolbar: { enabled: false },
  site: linkweb,
  base: '/',
  compressHTML: true,

  // Precarga instantánea en hover sobre enlaces de navegación
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'hover'
  },

  // CSS por ruta vía ?inline (sin fugas cruzadas ni HTML inflado)
  build: {
    inlineStylesheets: 'auto'
  },

  image: {
    service: passthroughImageService()
  },

  vite: {
    build: {
      target: 'esnext',
      minify: true,
      cssMinify: true,
      cssCodeSplit: true,
      sourcemap: false,
      chunkSizeWarningLimit: 800,
      rollupOptions: {
        output: {
          manualChunks(id) {
            const norm = id.replace(/\\/g, '/');
            if (norm.includes('/node_modules/firebase/')) return 'firebase';
            if (norm.includes('/node_modules/astro/')) return 'astro-core';
            if (
              norm.includes('/src/core/widev/') ||
              norm.includes('/src/core/layouts/principal.js')
            ) {
              return 'principal';
            }
          }
        }
      }
    }
  }
});
