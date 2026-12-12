import { HELP_PAGE_URL, readHelpPage } from '@app/scenes/help/help-page'
import { HeaderActive } from '@app/scenes/navigation/header-active'
import {
  activeNavId,
  composePage,
  PageScene,
} from '@app/scenes/pages/page-scene'
import { requestOrigin, toMetadata } from '@app/scenes/pages/seo'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

interface HelpPageProps {
  params: Promise<{ lang: string }>
}

/** The help page, or null. A CMS that cannot be read throws — the error page,
 * not a 404 a crawler would believe (DEVIATIONS D41). */
async function helpPage(lang: string) {
  const read = await readHelpPage(lang)
  if (read.status === 'failed') throw new Error(read.reason)
  return read.value
}

export async function generateMetadata({
  params,
}: HelpPageProps): Promise<Metadata> {
  const { lang } = await params
  // A CMS outage is the body's to report; the metadata simply adds nothing.
  const page = await helpPage(lang).catch(() => null)
  if (!page) return {}
  const origin = await requestOrigin()
  return toMetadata(page.seo, {
    title: page.title,
    path: HELP_PAGE_URL,
    locale: lang,
    ...(origin ? { origin } : {}),
  })
}

/**
 * `/[lang]/help` — the help centre (SF Phase 1 §4): the meta-page stored at
 * `/help`, composed and drawn by the shared renderer, like a landing page.
 * The legacy `help.*` components map onto the section kinds DS 9 moved into
 * the design package (`help-tiles`, `help-category-tiles`,
 * `product-category-tiles`, `article`).
 *
 * Draft preview and revalidation need nothing here: `forestServiceRequest`
 * reads the draft in draft mode (the `[lang]` layout draws the banner), and
 * the read is tagged `api/meta-pages`, which a publish busts through
 * `/events`. The `@modal` slot beside this page (the category sheet) is the
 * layout's and is unchanged.
 */
export default async function HelpPage({ params }: HelpPageProps) {
  const { lang } = await params
  const page = await helpPage(lang)
  if (!page) notFound()

  const composed = await composePage(page, { locale: lang })

  return (
    <div data-testid="help-page">
      <HeaderActive id={activeNavId(page, HELP_PAGE_URL)} />
      <main>
        <PageScene composed={composed} locale={lang} />
      </main>
    </div>
  )
}
