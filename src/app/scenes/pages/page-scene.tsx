import 'server-only'

import {
  getPageByUrl,
  listApplicableDocuments,
  type ActionResult,
} from '@paakd/actions'
import {
  needsSatisfied,
  PageRenderer,
  sectionRegistry,
  type ApplicableDocumentModel,
  type PageModel,
  type PageSlots,
  type ResolvedData,
  type SectionModel,
  type SectionNeeds,
  type SectionRegistry,
} from '@paakd/design'
import type { MetaPage } from '@paakd/entities'
import { cache } from 'react'
import { ClientLink } from '../../../lib/client-link'
import { toApplicableDocument } from '../legal/adapters'
import { SectionSignups } from './section-signups'
import { localiseHref, toPageModel } from '@paakd/design/cms-page'
import {
  collectResolverNeeds,
  defaultSources,
  resolveNeeds,
  type ResolverSources,
} from './resolver'

/**
 * page-scene.tsx — a CMS page, composed and rendered (SF Phase 1, task 3).
 *
 *   read → adapt (`toPageModel`) → collect (`collectResolverNeeds`, both
 *   zones) → resolve (`resolveNeeds`) → prune what did not resolve →
 *   `<PageRenderer>`
 *
 * The loading half (`composePage`, `readPageByUrl`, `loadPageByUrl`) is
 * separate from the rendering half (`PageScene`), so a route can read a page
 * for `generateMetadata` and its body without resolving twice, and the
 * category, collection and blog routes can compose a page they found another
 * way (`getPageByCommerceRef`, a post body).
 *
 * Prices: `defaultSources` asks `products/v1` for no currency, so tiles are
 * priced in the shop region's currency; shelves are served in the shopper's
 * (the cart context's — SF 2, which retired the product scene's
 * `DEFAULT_CURRENCY`).
 */

/** A page ready to render: the model, and what its sections asked for. */
export interface ComposedPage {
  page: PageModel
  resolved: ResolvedData
  /**
   * SF 22 (W32): the shop's newsletter consent document, read only when the
   * page places a newsletter section — what its tick box agrees to.
   */
  newsletterConsent?: ApplicableDocumentModel
}

export interface ComposeOptions {
  locale: string
  /**
   * Where the route serves the page (`PageModel.href`). A CMS document
   * defaults to `/<locale><url>` — its `url` is its storefront path.
   */
  href?: string
  /** Prefix for relative upload paths (`AdaptOptions.mediaBaseUrl`). */
  mediaBaseUrl?: string
  /** Default: the storefront's catalogue, recommendation and CMS reads. */
  sources?: ResolverSources
  registry?: SectionRegistry
}

const isDocument = (input: MetaPage | PageModel): input is MetaPage =>
  'pageType' in input

/** `/pages/summer` (or an editor's `pages/summer`) → `/en-GB/pages/summer`. */
const documentHref = (url: string, locale: string) =>
  localiseHref(locale, url.startsWith('/') ? url : `/${url}`)

// ---- D26: what did not resolve is not drawn ---------------------------------

/** A section's list of refs, cut to the ones that resolved. */
function pruneRefs(
  section: SectionModel,
  resolved: ResolvedData
): SectionModel {
  switch (section.kind) {
    case 'product-grid':
      return section.source === 'refs'
        ? {
            ...section,
            refs: section.refs.filter(ref =>
              Object.hasOwn(resolved.products, ref.productId)
            ),
          }
        : section
    case 'category-carousel':
      return {
        ...section,
        refs: section.refs.filter(ref =>
          Object.hasOwn(resolved.categories, ref.categoryId)
        ),
      }
    // SF Phase 14 §6: DS 22's home rail is ref-driven like the carousel — the
    // home page and its zones draw it, so it prunes the same way.
    case 'category-rail':
      return {
        ...section,
        refs: section.refs.filter(ref =>
          Object.hasOwn(resolved.categories, ref.categoryId)
        ),
      }
    default:
      return section
  }
}

/**
 * A ref-driven section left with no refs has nothing to draw, and its needs
 * are now vacuously met, so `needsSatisfied` would keep it. Only the kinds
 * whose whole content is their refs belong here.
 */
function drawsNothing(section: SectionModel): boolean {
  return section.kind === 'category-rail' && section.refs.length === 0
}

/**
 * The sections as they can be drawn with what resolved (D26).
 *
 * `PageRenderer` draws a section's skeleton until every id it declared is in
 * `resolved` — the right thing between two passes of a streamed page, and a
 * placeholder that never fills on a page rendered once, as these are. So:
 *
 * - a grid of refs or a carousel keeps the refs that resolved (three products,
 *   one failed → two cards; every one failed → the block's own "nothing to
 *   show", which draws nothing);
 * - a section whose needs are still unmet after that — a spotlight whose
 *   product failed, a collection that did not resolve — is left out.
 *
 * Every failed id was already logged, with the trace id, by the resolver.
 */
export function pruneUnresolved(
  sections: readonly SectionModel[],
  resolved: ResolvedData,
  registry: SectionRegistry = sectionRegistry
): SectionModel[] {
  return sections.flatMap(section => {
    const pruned = pruneRefs(section, resolved)
    const def = registry[pruned.kind]
    if (drawsNothing(pruned)) return []
    const needs: SectionNeeds = def?.needs
      ? (def.needs as (_section: SectionModel) => SectionNeeds)(pruned)
      : {}
    return needsSatisfied(needs, resolved) ? [pruned] : []
  })
}

// ---- loading ----------------------------------------------------------------

/**
 * Adapts (a CMS document) and resolves a page: the needs of `above` and
 * `below` are collected together and resolved in one pass, and the sections
 * are pruned to what resolved. A failed read never rejects — the resolver
 * logs and drops it; only a document `toPageModel` cannot build throws.
 */
export async function composePage(
  input: MetaPage | PageModel,
  options: ComposeOptions
): Promise<ComposedPage> {
  const { locale, registry = sectionRegistry } = options
  const adapted = isDocument(input)
    ? toPageModel(input, {
        locale,
        ...(options.mediaBaseUrl ? { mediaBaseUrl: options.mediaBaseUrl } : {}),
      })
    : input
  const href =
    options.href ??
    (isDocument(input) ? documentHref(input.url, locale) : adapted.href)

  const sections = [...adapted.above, ...adapted.below]
  const [resolved, newsletterConsent] = await Promise.all([
    resolveNeeds(
      collectResolverNeeds(sections, registry),
      locale,
      options.sources ?? defaultSources
    ),
    // SF 22 (W32): only a page that places a newsletter section asks.
    sections.some(section => section.kind === 'newsletter')
      ? readNewsletterConsent()
      : undefined,
  ])

  return {
    page: {
      ...adapted,
      ...(href ? { href } : {}),
      above: pruneUnresolved(adapted.above, resolved, registry),
      below: pruneUnresolved(adapted.below, resolved, registry),
    },
    resolved,
    ...(newsletterConsent ? { newsletterConsent } : {}),
  }
}

/**
 * The shop's own `newsletter` consent document, when it publishes one (DS 12,
 * as the home band reads it). A failed read is no document: the form still
 * validates an address, and no consent is claimed that was not given.
 */
async function readNewsletterConsent(): Promise<
  ApplicableDocumentModel | undefined
> {
  const applicable = await listApplicableDocuments({})
  const document =
    applicable.status === 'success'
      ? applicable.value.find(one => one.type === 'newsletter')
      : undefined
  return document ? toApplicableDocument(document) : undefined
}

/**
 * The page stored at `url` in `locale`, adapted, once per request — the
 * route's `generateMetadata` and its body share one read. `null` when there is
 * no such page (or, outside draft mode, no published one); `failed` when the
 * CMS could not be read, so a route never turns an outage into a 404.
 */
export const readPageByUrl = cache(
  async (
    url: string,
    locale: string
  ): Promise<ActionResult<PageModel | null>> => {
    const result = await getPageByUrl(url, locale)
    if (result.status !== 'success') return result
    if (!result.value) return { status: 'success', value: null }
    try {
      const page = toPageModel(result.value, { locale })
      return {
        status: 'success',
        value: { ...page, href: documentHref(result.value.url, locale) },
      }
    } catch {
      // `toPageModel` validates what it builds; a page it cannot build is a
      // document the storefront cannot read, not a missing one.
      return { status: 'failed', reason: 'Could not load this page.' }
    }
  }
)

/** `readPageByUrl`, then `composePage`: the page at `url`, ready to render. */
export async function loadPageByUrl(
  url: string,
  locale: string
): Promise<ActionResult<ComposedPage | null>> {
  const read = await readPageByUrl(url, locale)
  if (read.status !== 'success') return read
  if (!read.value) return { status: 'success', value: null }
  return { status: 'success', value: await composePage(read.value, { locale }) }
}

// ---- Baymard L7 -------------------------------------------------------------

/** The route segment in front of an entity's own path. */
const ROUTE_PREFIXES = new Set(['pages', 'c', 'collections'])

/**
 * The `Header` world a page belongs to (Baymard L7): its commerce entity's
 * handle (or id), else the first segment of its path under the route —
 * `/pages/gravel/summer-sale` is in `gravel`. A world is a `MegaMenuPanel`
 * whose `id` is that handle; with no panel of that id nothing is highlighted.
 */
export function activeNavId(
  page: Pick<PageModel, 'commerce'> | null,
  path: string
): string | undefined {
  if (page?.commerce) return page.commerce.handle ?? page.commerce.id
  const segments = path.split('/').filter(Boolean)
  const first = ROUTE_PREFIXES.has(segments[0] ?? '')
    ? segments[1]
    : segments[0]
  return first || undefined
}

// ---- rendering --------------------------------------------------------------

export interface PageSceneProps {
  /** A composed page, or `null` when the route has none (a category without
   * a CMS page): then the listing renders alone. */
  composed: ComposedPage | null
  locale: string
  /** `listing` is the category and collection routes' product listing. */
  slots?: PageSlots
}

/**
 * A composed page through the shared renderer: `above` → the listing slot →
 * `below`. Nothing here opens a dialog (Baymard M3); a newsletter section is
 * an inline form, and the cookie banner is the layout's bottom region.
 *
 * `ClientLink`, not `next/link`: the blocks are client components, and a
 * server scene handing them `next/link` crashes the page (B59).
 */
export function PageScene({ composed, locale, slots }: PageSceneProps) {
  if (!composed) {
    if (!slots?.header && !slots?.listing && !slots?.footer) return null
    return (
      <div
        data-slot="page-scene"
        data-testid="page-scene"
        className="flex w-full flex-col"
      >
        {slots.header}
        {slots.listing ? (
          <div data-testid="page-listing-slot">{slots.listing}</div>
        ) : null}
        {slots.footer}
      </div>
    )
  }
  // SF 22 (W31, W32): the sections' signups reach the app through context.
  return (
    <SectionSignups
      {...(composed.newsletterConsent
        ? { newsletterConsent: composed.newsletterConsent }
        : {})}
    >
      <PageRenderer
        page={composed.page}
        resolved={composed.resolved}
        locale={locale}
        linkComponent={ClientLink}
        {...(slots ? { slots } : {})}
      />
    </SectionSignups>
  )
}
