import {
  CONTACT_PAGE_PATH,
  readContactPage,
} from '@app/scenes/contact-page/contact-page'
import { composePage, PageScene } from '@app/scenes/pages/page-scene'
import { requestOrigin, toMetadata } from '@app/scenes/pages/seo'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

interface ContactPageProps {
  params: Promise<{ lang: string }>
}

/** The contact page, or null. A CMS that cannot be read throws — the error
 * page, not a 404 (DEVIATIONS D41). */
async function contactPage(lang: string) {
  const read = await readContactPage(lang)
  if (read.status === 'failed') throw new Error(read.reason)
  return read.value
}

export async function generateMetadata({
  params,
}: ContactPageProps): Promise<Metadata> {
  const { lang } = await params
  const page = await contactPage(lang).catch(() => null)
  if (!page) return {}
  const origin = await requestOrigin()
  // `contact-page` has no SEO component: the document's title and path.
  return toMetadata(undefined, {
    title: page.title,
    path: CONTACT_PAGE_PATH,
    locale: lang,
    ...(origin ? { origin } : {}),
  })
}

/**
 * `/[lang]/contact-page` — the contact page (SF Phase 1 §4): Forest's
 * `contact-page` document, its `contacts` zone adapted to sections and drawn
 * by the shared renderer. Read tagged `api/contact-pages`; a publish busts it
 * through `/events`, and draft mode reads the draft (the `[lang]` layout
 * draws the banner).
 */
export default async function ContactPage({ params }: ContactPageProps) {
  const { lang } = await params
  const page = await contactPage(lang)
  if (!page) notFound()

  const composed = await composePage(page, { locale: lang })

  return (
    <div data-testid="contact-page" className="flex min-h-screen flex-col">
      <main className="flex-1">
        <PageScene composed={composed} locale={lang} />
      </main>
    </div>
  )
}
