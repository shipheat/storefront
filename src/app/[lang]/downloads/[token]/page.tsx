import { DownloadLinkScene } from '@app/scenes/mail-links/download-link-scene'
import { getHumanCheckSiteKey } from '@paakd/actions'
import { openSession } from '@app/lib/paakd'
import { cookies } from 'next/headers'
import { Container } from '@paakd/design'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

/**
 * `/downloads/<token>` (SF 18 task 6, W5): where the digital-delivery mail
 * links (Phase 122 adds the link). Outside `account/`: a guest bought it with
 * no account, and a customer may open the mail anywhere. Nothing is resolved
 * on render — each resolution is counted — so the scene asks for a press.
 * Whether a session exists decides whether the order's address is asked
 * (B300: a guest's purchase is matched on it) and whether a refusal offers a
 * sign-in. The shop's human-check key is read here, as `/track-order` reads
 * it: the backend asks for the check after failed tries. The token is
 * base64url (`digitalservice/grants.go`), so the path carries it as it is.
 */
export default async function DownloadLinkPage({
  params,
}: {
  params: Promise<{ lang: string; token: string }>
}) {
  const { lang, token } = await params
  const [session, humanCheckSiteKey] = await Promise.all([
    openSession((await cookies()).get('heatse')?.value).catch(() => null),
    getHumanCheckSiteKey(),
  ])

  return (
    <Container>
      <DownloadLinkScene
        lang={lang}
        token={token}
        signedIn={Boolean(session?.accessToken?.token)}
        humanCheckSiteKey={humanCheckSiteKey}
      />
    </Container>
  )
}
