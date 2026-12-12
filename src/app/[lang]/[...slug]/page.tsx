import { isStorefrontLang } from '@app/lib/request-lang'
import { HeaderActive } from '@app/scenes/navigation/header-active'
import {
  activeNavId,
  composePage,
  PageScene,
  readPageByUrl,
} from '@app/scenes/pages/page-scene'
import { lookupPath } from '@app/scenes/pages/route-lookup'
import { requestOrigin, toMetadata } from '@app/scenes/pages/seo'
import { type PageModel } from '@paakd/design'
import { servesPageType } from '@routes/pages/[...slug]/landing'
import type { Metadata, Route } from 'next'
import { draftMode } from 'next/headers'
import { notFound, permanentRedirect, redirect } from 'next/navigation'
import { localeHref, rootUrl } from './root'

interface Props {
  params: Promise<{ lang: string; slug: string[] }>
}

/** The page model the scene renders, with the href `readPageByUrl` adds. */
type RootPageModel = PageModel & { href?: string }

type Outcome =
  | { kind: 'page'; page: RootPageModel }
  | { kind: 'redirect'; href: Route; permanent: boolean }
  | { kind: 'missing' }

/**
 * What this url is, in the order of `design.md` §4. Draft mode skips the
 * manifest: an unpublished page is in no manifest, and the editor's preview
 * must still land on it.
 *
 * A CMS that cannot be read throws — the error page, not a 404 a crawler would
 * believe. `readPageByUrl` is cached per request, so the metadata and the body
 * read a page once.
 */
async function resolve(url: string, lang: string): Promise<Outcome> {
  // B364: a stale `/_next/static/…` chunk skips the proxy and lands here with
  // `_next` as its language. No language, no page, and nothing to ask the CMS.
  if (!isStorefrontLang(lang)) return { kind: 'missing' }
  const draft = (await draftMode()).isEnabled
  if (!draft) {
    const found = await lookupPath(url, lang)
    if (found.kind === 'redirect') {
      return {
        kind: 'redirect',
        href: localeHref(lang, found.to),
        permanent: found.permanent,
      }
    }
    if (found.kind === 'none') return { kind: 'missing' }
  }

  const read = await readPageByUrl(url, lang)
  if (read.status === 'failed') throw new Error(read.reason)
  const page =
    read.value && servesPageType(read.value.type) ? read.value : undefined
  return page ? { kind: 'page', page } : { kind: 'missing' }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params
  const url = rootUrl(slug)
  // A CMS outage, a redirect and a miss are the body's to answer; the metadata
  // simply adds nothing.
  const outcome = await resolve(url, lang).catch((): Outcome => ({
    kind: 'missing',
  }))
  if (outcome.kind !== 'page') return {}
  const origin = await requestOrigin()
  return toMetadata(outcome.page.seo, {
    title: outcome.page.title,
    path: url,
    locale: lang,
    ...(origin ? { origin } : {}),
  })
}

/**
 * `/[lang]/<path…>` — a `landing` or `custom` page the CMS holds at a root
 * path (SF Phase 14 §3, §4). Next resolves every storefront route first: this
 * catch-all is reached only for a path none of them owns, so a route always
 * wins over a CMS page.
 *
 * Outside draft mode the manifest is asked before Strapi: a path no page claims
 * costs no page read, and a renamed page answers a redirect instead of a 404.
 * A manifest that could not be read falls back to the read the `/pages/` route
 * has always made.
 */
export default async function RootPage({ params }: Props) {
  const { lang, slug } = await params
  const url = rootUrl(slug)
  const outcome = await resolve(url, lang)

  // Next's redirects are thrown signals: they are raised here, never inside a
  // try, and nothing runs after them.
  if (outcome.kind === 'redirect') {
    if (outcome.permanent) permanentRedirect(outcome.href)
    redirect(outcome.href)
  }
  if (outcome.kind === 'missing') notFound()

  const composed = await composePage(outcome.page, { locale: lang })

  return (
    <div data-testid="root-page">
      <HeaderActive id={activeNavId(outcome.page, url)} />
      <main>
        <PageScene composed={composed} locale={lang} />
      </main>
    </div>
  )
}
