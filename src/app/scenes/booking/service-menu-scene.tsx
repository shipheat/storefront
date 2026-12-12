import {
  Container,
  H1,
  ServiceMenu,
  type ServiceLinkModel,
  type ServiceMenuLabels,
} from '@paakd/design'
import { ClientLink } from '../../../lib/client-link'

export interface ServiceMenuSceneLabels extends ServiceMenuLabels {
  title: string
  intro: string
}

export interface ServiceMenuSceneProps {
  services: ServiceLinkModel[]
  locale: string
  labels: ServiceMenuSceneLabels
}

/**
 * The services page's body (SF 28): its heading and a warm line, then the
 * menu. The page owns the `h1`; the menu, untitled, adds none.
 */
export function ServiceMenuScene({
  services,
  locale,
  labels,
}: ServiceMenuSceneProps) {
  const { title, intro, ...menuLabels } = labels
  return (
    <main data-testid="service-menu-page">
      <Container className="flex flex-col gap-3 pt-10">
        <H1>{title}</H1>
        <p className="max-w-prose text-body text-pretty text-muted-foreground">
          {intro}
        </p>
      </Container>
      <ServiceMenu
        services={services}
        locale={locale}
        labels={menuLabels}
        linkComponent={ClientLink}
        className="pt-6"
      />
    </main>
  )
}
