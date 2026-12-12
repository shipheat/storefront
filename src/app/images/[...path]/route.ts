/**
 * B296: an image missing from `public/images` answers 404. Without this the
 * proxy skipped `/images`, the request fell to `[lang]/[...slug]` with
 * `images` as the language, and the shopper's browser got a 200 not-found
 * page — a broken image that never showed up as a 404. Files that exist are
 * served from `public/` before any route is tried, so this only sees misses.
 */
export function GET() {
  return new Response(null, {
    status: 404,
    headers: { 'Cache-Control': 'no-store' },
  })
}
