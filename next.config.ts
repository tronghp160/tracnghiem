import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  // Import batches are sent as server-action payloads of up to ~3 MB (Vercel caps request bodies at 4.5 MB).
  experimental: {
    serverActions: { bodySizeLimit: '4mb' },
  },
  // PGlite (dev DB) ships a wasm bundle and must not be bundled.
  serverExternalPackages: ['@electric-sql/pglite'],
};

export default nextConfig;
