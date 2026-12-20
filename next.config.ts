import type { NextConfig } from "next";
import { readFileSync } from "node:fs";
import withSerwistInit from '@serwist/next';

const isStaticExport = process.env.BUILD_TARGET === 'capacitor';
const { version } = JSON.parse(readFileSync('./package.json', 'utf8')) as { version: string };

const nextConfig: NextConfig = {
  output: isStaticExport ? 'export' : 'standalone',
  env: {
    NEXT_PUBLIC_APP_VERSION: version,
  },
  images: {
    unoptimized: true,
  },
  turbopack: {},
};

const withSerwist = withSerwistInit({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  disable: process.env.NODE_ENV === 'development' || isStaticExport,
});

export default isStaticExport ? nextConfig : withSerwist(nextConfig);
