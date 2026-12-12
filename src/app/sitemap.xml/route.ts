import { buildSitemap } from '../sitemap-data'

/** A sitemap must use the request's shop origin, never a build-time host. */
export const dynamic = 'force-dynamic'

const HOST = /^[a-z0-9.-]+(:\d{1,5})?$/i

function xmlEscape(value: string): string {
  return value.replace(/[&<>"']/g, char => {
    switch (char) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      default:
        return '&apos;'
    }
  })
}

export async function GET(request: Request): Promise<Response> {
  const host = (request.headers.get('host') || '').trim()
  const origin = HOST.test(host)
    ? `${/^(localhost|127\.0\.0\.1)(:|$)/i.test(host) ? 'http' : 'https'}://${host}`
    : undefined
  if (!origin) {
    return new Response('Sitemap unavailable', {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    })
  }

  let entries: Awaited<ReturnType<typeof buildSitemap>>
  try {
    entries = await buildSitemap(origin)
  } catch {
    return new Response('Sitemap unavailable', {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    })
  }
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.map(entry => {
      const lastModified = entry.lastModified
      const lastmod = lastModified
        ? `<lastmod>${xmlEscape(lastModified instanceof Date ? lastModified.toISOString() : lastModified)}</lastmod>`
        : ''
      return `<url><loc>${xmlEscape(entry.url)}</loc>${lastmod}</url>`
    }),
    '</urlset>',
  ].join('')

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=45',
    },
  })
}
