import type { NextConfig } from "next";
import withSerwistInit from '@serwist/next';

const isStaticExport = process.env.BUILD_TARGET === 'capacitor';

const nextConfig: NextConfig = {
  output: isStaticExport ? 'export' : 'standalone',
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
