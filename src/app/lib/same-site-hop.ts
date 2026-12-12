/** A cross-site arrival must navigate once on this host before Strict cookies appear. */
export function sameSiteHop(url: URL): Response {
  const next = new URL(url.toString())
  next.searchParams.set('hop', '1')
  const target = escapeHtml(`${next.pathname}${next.search}`)
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8">` +
      `<meta name="referrer" content="no-referrer">` +
      `<meta http-equiv="refresh" content="0;url=${target}">` +
      `</head><body><a href="${target}">Continue</a></body></html>`,
    {
      status: 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
      },
    }
  )
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}
