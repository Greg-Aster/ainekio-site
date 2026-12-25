import type { APIRoute } from 'astro'
import { url } from '../utils/url-utils'

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('https://ainek.io')
  const isGithubPagesPreview = origin.hostname.endsWith('.github.io')
  const robotsTxt = (
    isGithubPagesPreview
      ? [
          'User-agent: *',
          'Disallow: /',
          '',
          `Sitemap: ${new URL(url('/sitemap-index.xml'), origin).href}`,
          '',
        ]
      : [
          'User-agent: *',
          'Allow: /',
          'Disallow: /configs/',
          'Disallow: /new-post/',
          'Disallow: /friends/',
          '',
          `Sitemap: ${new URL(url('/sitemap-index.xml'), origin).href}`,
          '',
        ]
  ).join('\n')

  return new Response(robotsTxt, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  })
}
