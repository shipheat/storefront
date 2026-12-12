import { GuestOrderTracker } from '@app/scenes/order-tracker/guest-order-tracker'
import { getHumanCheckSiteKey } from '@paakd/actions'
import { Container } from '@paakd/design'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'

interface PageProps {
  params: Promise<{ lang: string }>
}

export function generateMetadata(): Metadata {
  const { t } = createTranslation('track-order')
  return { title: t('form.heading') }
}

/**
 * `/track-order` (SF 3 task 7, Baymard A4): a guest finds an order by its
 * number and email. Nothing is read on render — the lookup is the form's
 * server action — so the page is the design system's form and the view it
 * opens into.
 */
export default async function TrackOrderPage({ params }: PageProps) {
  const { lang } = await params
  const humanCheckSiteKey = await getHumanCheckSiteKey()

  return (
    <Container
      className="my-8 flex flex-col items-center"
      data-testid="track-order-page"
    >
      <GuestOrderTracker lang={lang} humanCheckSiteKey={humanCheckSiteKey} />
    </Container>
  )
}
