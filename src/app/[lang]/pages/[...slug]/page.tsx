import { HeaderActive } from '@app/scenes/navigation/header-active'
import {
  activeNavId,
  composePage,
  PageScene,
  readPageByUrl,
} from '@app/scenes/pages/page-scene'
import { lookupPath } from '@app/scenes/pages/route-lookup'
import { requestOrigin, toMetadata } from '@app/scenes/pages/seo'
import type { Metadata } from 'next'
import { notFound, permanentRedirect, redirect } from 'next/navigation'
import { localeHref } from '@routes/[...slug]/root'
import { landingUrl, servesPageType } from './landing'

interface Props {
  params: Promise<{ lang: string; slug: string[] }>
}

/**
 * The landing page stored at this url, or null for one this route does not
 * serve. `readPageByUrl` is cached per request, so the metadata and the body
 * read it once. A CMS that cannot be read throws — the error page, not a 404
 * a crawler would believe.
 */
async function landingPage(lang: string, slug: readonly string[]) {
  const read = await readPageByUrl(landingUrl(slug), lang)
  if (read.status === 'failed') throw new Error(read.reason)
  return read.value && servesPageType(read.value.type) ? read.value : null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params
  // A CMS outage is the body's to report; the metadata simply adds nothing.
  const page = await landingPage(lang, slug).catch(() => null)
  if (!page) return {}
  const origin = await requestOrigin()
  return toMetadata(page.seo, {
    title: page.title,
    path: landingUrl(slug),
    locale: lang,
    ...(origin ? { origin } : {}),
  })
}

/**
 * `/[lang]/pages/<slug…>` — a `landing` or `custom` page composed in the CMS
 * (SF Phase 1 §4): read by url, adapted, its commerce and blog references
 * resolved in one pass, rendered through the shared renderer.
 *
 * Draft preview needs nothing here: in draft mode `forestServiceRequest` reads
 * the draft, uncached, and the `[lang]` layout draws the banner; outside it
 * Strapi returns published documents only, so a draft-only page 404s. Reads
 * are tagged `api/meta-pages` (and `api/blog-posts` for post lists), and a
 * publish revalidates them through `/events` (Phase 58); the `[lang]` layout
 * reads the session and draft mode, so the route itself renders per request
 * and exports no segment config.
 */
export default async function LandingPage({ params }: Props) {
  const { lang, slug } = await params
  const url = landingUrl(slug)
  const page = await landingPage(lang, slug)
  if (!page) {
    // SF Phase 14 §4: a page renamed away from this address answers a redirect
    // instead of a 404 — the same lookup the root route makes. Next's redirects
    // are thrown signals, so they are raised here and nothing follows them.
    const renamed = await lookupPath(url, lang)
    if (renamed.kind === 'redirect') {
      const href = localeHref(lang, renamed.to)
      if (renamed.permanent) permanentRedirect(href)
      redirect(href)
    }
    notFound()
  }

  const composed = await composePage(page, { locale: lang })

  return (
    <div data-testid="landing-page">
      <HeaderActive id={activeNavId(page, url)} />
      <main>
        <PageScene composed={composed} locale={lang} />
      </main>
    </div>
  )
}
