import { GiftCardBalanceScene } from '@app/scenes/gift-card-balance/gift-card-balance-scene'
import { getHumanCheckSiteKey } from '@paakd/actions'
import { Container } from '@paakd/design'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'

interface PageProps {
  params: Promise<{ lang: string }>
}

export function generateMetadata(): Metadata {
  const { t } = createTranslation('gift-card-balance')
  return { title: t('heading') }
}

/**
 * `/gift-card-balance` (SF 3 task 11): what is left on a gift card, by its
 * code. It sits outside `/account`, so no guard runs — a card's recipient may
 * have no account. Nothing is read on render and the page takes no
 * `searchParams`: the code reaches the server in the form's server action and
 * never in a URL, where a log, a referrer or a history entry would keep it.
 */
export default async function GiftCardBalancePage({ params }: PageProps) {
  const { lang } = await params
  const humanCheckSiteKey = await getHumanCheckSiteKey()

  return (
    <Container
      className="my-8 flex flex-col items-center"
      data-testid="gift-card-balance-page"
    >
      <GiftCardBalanceScene lang={lang} humanCheckSiteKey={humanCheckSiteKey} />
    </Container>
  )
}
