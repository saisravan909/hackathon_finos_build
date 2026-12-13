import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

const rawPort = process.env.PORT ?? '5173';
const port = Number(rawPort);
const basePath = process.env.BASE_PATH ?? '/';
const analyticsOrigin = process.env.VITE_ANALYTICS_ENDPOINT
  ? (() => {
      try {
        return new URL(process.env.VITE_ANALYTICS_ENDPOINT).origin;
      } catch {
        return '';
      }
    })()
  : '';
const apiOrigin = process.env.VITE_API_BASE_URL
  ? (() => {
      try {
        return new URL(process.env.VITE_API_BASE_URL).origin;
      } catch {
        return '';
      }
    })()
  : '';

const productionCspMeta = {
  name: 'production-csp-meta',
  transformIndexHtml(html: string) {
    const content = `default-src 'self'; base-uri 'self'; object-src 'none'; form-action 'self'; script-src 'self' https://*.clerk.accounts.dev https://*.clerk.com https://frontend-api.clerk.dev; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https://img.clerk.com https://*.clerk.com; connect-src 'self' https://*.clerk.accounts.dev https://*.clerk.com https://frontend-api.clerk.dev${analyticsOrigin ? ` ${analyticsOrigin}` : ''}${apiOrigin ? ` ${apiOrigin}` : ''}; frame-src 'self' https://*.clerk.accounts.dev https://*.clerk.com; worker-src 'self' blob:; media-src 'self';`;
    return html.replace('</head>', `<meta http-equiv="Content-Security-Policy" content="${content}" />\n  </head>`);
  },
};

export default defineConfig(({ command }) => ({
  base: basePath,
  plugins: [
    react(),
    tailwindcss(),
    ...(command === 'build' ? [productionCspMeta] : []),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
    dedupe: ['react', 'react-dom'],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, 'dist/public'),
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: '0.0.0.0',
    allowedHosts: true,
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
    },
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: '0.0.0.0',
    allowedHosts: true,
  },
}));
