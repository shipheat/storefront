import {
  renderSectionRows,
  sectionRegistry,
  type ApplicableDocumentModel,
  type ResolvedData,
  type SectionModel,
  type SectionRegistry,
} from '@paakd/design'
import { ClientLink } from '../../../lib/client-link'
import { SectionSignups } from '../pages/section-signups'

export interface ZoneSceneProps {
  sections: readonly SectionModel[]
  resolved: ResolvedData
  locale: string
  /** Names the zone in the DOM: `home-zone-above`. */
  zone?: 'above' | 'contents' | 'below'
  registry?: SectionRegistry
  /** SF 22 (W32): the shop's newsletter document, for a newsletter section. */
  newsletterConsent?: ApplicableDocumentModel
}

/**
 * One of the home page's CMS zones (SF Phase 14 §5).
 *
 * The rows are DS 22's — `renderSectionRows` is what `PageRenderer` and
 * `BlogPostPage` draw with, so a zone of the home page groups and spans exactly
 * as the same blocks would on a composed page. An empty zone renders nothing,
 * not an empty wrapper: the fixed sections must sit against each other as they
 * do today when the CMS adds nothing.
 *
 * `showUnknown` is off, as on a published page: a block this storefront does not
 * know is left out rather than drawn as a placeholder in front of shoppers.
 */
export function ZoneScene({
  sections,
  resolved,
  locale,
  zone,
  registry = sectionRegistry,
  newsletterConsent,
}: ZoneSceneProps) {
  if (sections.length === 0) return null

  return (
    <div data-testid={zone ? `home-zone-${zone}` : 'home-zone'}>
      {/* SF 22 (W31): the sections' signups reach the app through context. */}
      <SectionSignups {...(newsletterConsent ? { newsletterConsent } : {})}>
        {renderSectionRows(sections, {
          resolved,
          locale,
          linkComponent: ClientLink,
          registry,
          showUnknown: false,
        })}
      </SectionSignups>
    </div>
  )
}
