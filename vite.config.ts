import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import http from 'http';
import https from 'https';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

function gracefulDevApiProxy(): Plugin {
  const targetStr =
    process.env.VITE_DEV_API_PROXY_TARGET || 'http://127.0.0.1:4000';
  const targetUrl = new URL(targetStr);
  const client = targetUrl.protocol === 'https:' ? https : http;

  return {
    name: 'graceful-dev-api-proxy',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '';
        if (!url.startsWith('/api') && !url.startsWith('/health')) {
          next();
          return;
        }

        const proxyReq = client.request(
          {
            protocol: targetUrl.protocol,
            hostname: targetUrl.hostname,
            port:
              targetUrl.port || (targetUrl.protocol === 'https:' ? 443 : 80),
            method: req.method,
            path: url,
            headers: req.headers,
          },
          (proxyRes) => {
            res.writeHead(proxyRes.statusCode ?? 502, proxyRes.headers);
            proxyRes.pipe(res, {end: true});
          },
        );

        proxyReq.on('error', () => {
          if (!res.headersSent) {
            res.writeHead(503, {'Content-Type': 'application/json'});
            res.end(
              JSON.stringify({
                error: {
                  code: 'BACKEND_UNAVAILABLE',
                  message:
                    'Backend API server is not running in this development preview.',
                },
              }),
            );
          } else if (!res.writableEnded) {
            res.end();
          }
        });

        req.pipe(proxyReq, {end: true});
      });
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      gracefulDevApiProxy(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
