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
  // PGlite (dev DB) ships a wasm bundle and must not be bundled.
  serverExternalPackages: ['@electric-sql/pglite'],
};

export default nextConfig;
