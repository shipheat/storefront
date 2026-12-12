import 'server-only'

import { currentTraceId, getPageByUrl } from '@paakd/actions'
import {
  ResolvedDataSchema,
  sectionRegistry,
  type ResolvedData,
  type SectionModel,
  type SectionRegistry,
  type SeoModel,
} from '@paakd/design'
import { toSeoModel, toZoneModels } from '@paakd/design/cms-page'
import { cache } from 'react'
import {
  missingCollectionHandles,
  withoutButtonsTo,
} from '../pages/collection-links'
import { pruneUnresolved } from '../pages/page-scene'
import {
  collectResolverNeeds,
  defaultSources,
  resolveNeeds,
  type ResolverSources,
} from '../pages/resolver'

/**
 * What the CMS adds to the home page (SF Phase 14 §5): three zones drawn around
 * and between its fixed sections, and the `sections` zone the fixed sections
 * themselves read (task 5).
 */
export interface HomeZones {
  /** Before the hero. */
  above: SectionModel[]
  /** After the hero, before the events block. */
  contents: SectionModel[]
  /** After the last fixed section, before the footer. */
  below: SectionModel[]
  /** The home document's fixed sections, matched by kind in task 5. */
  sections: SectionModel[]
  resolved: ResolvedData
  /** The home page's own SEO component, when it has one. */
  seo?: SeoModel
}

/** No home document, or one that could not be read: the page as it was. */
export const EMPTY_HOME_ZONES: HomeZones = {
  above: [],
  contents: [],
  below: [],
  sections: [],
  resolved: ResolvedDataSchema.parse({}),
}

export interface LoadHomeZonesOptions {
  registry?: SectionRegistry
  sources?: ResolverSources
}

function logEmpty(reason: string, lang: string): void {
  // eslint-disable-next-line no-console
  console.warn(
    '[home-zones] unreadable; the home page keeps its own sections',
    {
      locale: lang,
      reason,
      traceId: currentTraceId(),
    }
  )
}

/**
 * The home document's zones for `lang`, adapted, resolved and pruned — or
 * `EMPTY_HOME_ZONES`.
 *
 * The needs of all four zones are collected together and resolved in **one**
 * pass: this is the shop's busiest page, and a pass per zone would be a second
 * round of catalogue reads. Whatever did not resolve is pruned, so a section is
 * never drawn empty; the resolver has already logged it. A button to a
 * collection the shop does not have is pruned too (B689).
 *
 * It never throws. A home page that fails is a home page without CMS blocks,
 * not an error page — the fixed sections are the shop's own content.
 *
 * `cache()` per request, so `generateMetadata` and the page share one read.
 */
export const loadHomeZones = cache(
  async (
    lang: string,
    options: LoadHomeZonesOptions = {}
  ): Promise<HomeZones> => {
    const { registry = sectionRegistry, sources = defaultSources } = options
    const read = await getPageByUrl('/', lang)
    if (read.status !== 'success') {
      logEmpty(read.reason, lang)
      return EMPTY_HOME_ZONES
    }
    // No home document yet, or one saved as another type: nothing to draw.
    if (!read.value || read.value.pageType !== 'home') return EMPTY_HOME_ZONES

    try {
      const zones = toZoneModels(read.value, { locale: lang })
      const every = [
        ...zones.above,
        ...zones.contents,
        ...zones.below,
        ...zones.sections,
      ]
      // B689: alongside the catalogue reads, which buttons link to a
      // collection the shop does not have — those are not drawn.
      const [resolved, missing] = await Promise.all([
        resolveNeeds(collectResolverNeeds(every, registry), lang, sources),
        missingCollectionHandles(every, lang),
      ])
      const zone = (sections: SectionModel[]) =>
        withoutButtonsTo(pruneUnresolved(sections, resolved, registry), missing)
      const seo = toSeoModel(read.value.seo, { locale: lang })
      return {
        above: zone(zones.above),
        contents: zone(zones.contents),
        below: zone(zones.below),
        sections: zone(zones.sections),
        resolved,
        ...(seo ? { seo } : {}),
      }
    } catch (error) {
      // A document this storefront cannot adapt is not a broken home page.
      logEmpty(error instanceof Error ? error.message : String(error), lang)
      return EMPTY_HOME_ZONES
    }
  }
)
