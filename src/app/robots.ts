import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/cart', '/checkout', '/account', '/admin', '/orders', '/login', '/auth'] },
    sitemap: 'https://www.thekskinstudio.com/sitemap.xml',
  }
}
