import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Native SQLite driver must stay out of the bundle.
  serverExternalPackages: ['@libsql/client', 'libsql'],
  images: {
    // Product and section imagery is served from the store's own Shopify CDN.
    remotePatterns: [
      { protocol: 'https', hostname: 'www.thekskinstudio.com', pathname: '/cdn/**' },
      { protocol: 'https', hostname: 'thekskinstudio.com', pathname: '/cdn/**' },
      { protocol: 'https', hostname: 'cdn.shopify.com', pathname: '/**' },
    ],
    loader: 'custom',
    loaderFile: './src/lib/image-loader.ts',
  },
}

export default nextConfig
