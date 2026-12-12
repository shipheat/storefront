import { UnsubscribeScene } from '@app/scenes/hype/unsubscribe-scene'

interface Props {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ token?: string }>
}

/**
 * `/[lang]/hype/unsubscribe?token=` — the "leave the list" link every hype
 * alert carries (DS Phase 10).
 *
 * The token reaches the scene unread: leaving is a click, not a page load, so
 * a mail client that pre-fetches the link cannot unsubscribe anyone.
 */
export default async function HypeUnsubscribePage({ searchParams }: Props) {
  const { token } = await searchParams

  return (
    <div data-testid="hype-unsubscribe-page">
      <UnsubscribeScene token={token ?? ''} />
    </div>
  )
}
