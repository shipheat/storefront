import {
  getCategoryThumbnails,
  getCategoryTree,
  getStoreSettings,
  type CategoryNode,
} from '@paakd/actions'
import type {
  CategoryTileModel,
  DealModel,
  EventModel,
  HeroSlide,
  MediaImage,
  ProductTileModel,
  ResolvedData,
  SectionModel,
  SectionOf,
  ServiceLinkModel,
  StoryBlockModel,
  SupportItem,
  WhyUsCardModel,
} from '@paakd/design'
import {
  accessoriesFromBlock,
  appFromBlock,
  blockOfKind,
  categoriesFromBlock,
  dealsFromBlock,
  eventsFromBlock,
  heroFromBlock,
  newsletterFromBlock,
  storyFromBlock,
  supportFromBlock,
  whyUsFromBlock,
} from './from-blocks'
import { stockPhoto } from '../../lib/stock-photo'
import { bookingsOffered, loadServiceLinks } from '../booking/services'

/**
 * adapters.ts — the only seam between the home page's data and the design
 * system. `home-scene.tsx` renders whatever comes out of `loadHomeData` and
 * maps nothing itself, which is what lets a section swap its source (a CMS
 * collection, a catalogue call) without the page changing at all.
 *
 * SF 25 (W45): the page shows only what the shop gives it. The hero is the
 * editor's carousel, else one slide with the store's name and slogan
 * (`getStoreSettings`, a live Strapi read). The categories are the editor's
 * rail, else the shop's own top-level categories. Every other section comes
 * from its block in the CMS home document (SF Phase 14 §5), and a section the
 * editor did not fill is not drawn. Nothing comes from `@paakd/design`'s
 * fixtures: their links lead to pages no shop has, and their products cannot
 * be bought. `design-fixtures-guard.spec.ts` holds the app to that.
 *
 * No money is converted here. Every price on this page arrives as a
 * `ProductTileModel` already denominated in minor units, so nothing rounds or
 * multiplies an amount between the source and the tile.
 */

/**
 * Every string the home page shows that is not part of its data. The route
 * passes the shopper's words (`common` → `home.*`); these are the English
 * defaults a spec or a caller without them gets.
 */
export interface HomeCopy {
  /** The store-name hero's call to action (SF 25). */
  heroCta: string
  /** The heading over the shop's own categories (SF 25). */
  categoriesTitle: string
  /** The heading over a CMS product grid that names none (SF 25). */
  productsTitle: string
  /** SF 28: the store hero's first call to action, while bookings are offered. */
  bookCta: string
  /** SF 28: the booking band's heading, line and way to every service. */
  bookingTitle: string
  bookingText: string
  bookingAll: string
  /** SF 28: under each home-page deal (the design's own says "Shop the bike"). */
  dealCta: string
}

export const defaultHomeCopy: HomeCopy = {
  heroCta: 'Shop now',
  categoriesTitle: 'Shop by category',
  productsTitle: 'Our products',
  bookCta: 'Book an appointment',
  bookingTitle: 'Time for you',
  bookingText:
    'Pick a treatment, then a time that suits you. It only takes a minute.',
  bookingAll: 'See all treatments',
  dealCta: 'Take a look',
}

/** The fields of `setting` the home page reads; everything else is unused. */
export interface HomeStoreSettings {
  storeName?: string
  slogan?: string
}

/** What the home page reads from the shop: its settings and its categories. */
export interface HomeSources extends HomeStoreSettings {
  /**
   * The shop's top-level categories as tiles (SF 25, `homeCategoryTiles`).
   * None, and the page has no category rail unless the CMS places one.
   */
  categoryTiles?: CategoryTileModel[]
  /**
   * SF 28: the first services on the salon's menu, while bookings are
   * offered (`bookingsOffered`). None, and the page leads with products.
   */
  services?: ServiceLinkModel[]
}

/**
 * The home page's sections. Each one but the hero is drawn only when the
 * model carries it (SF 25), in the order `home-scene.tsx` fixes.
 */
export interface HomeSceneModel {
  /** BCP 47 tag the blocks format their dates with. */
  locale: string
  /**
   * The editor's slides, else one from the store's name; empty — no hero —
   * when the shop has neither.
   */
  hero: HeroSlide[]
  /**
   * SF 28 (DB-Q1): the booking band right after the hero — the first
   * services and the way to all of them. Absent while bookings are not
   * offered.
   */
  booking?: {
    title: string
    text: string
    services: ServiceLinkModel[]
    action: { label: string; href: string }
  }
  events?: {
    title: string
    text?: string
    events: EventModel[]
    cta?: { href: string }
  }
  support?: SupportItem[]
  /**
   * The editor's category rail, else the shop's own categories; absent when
   * the shop has no category with a photo.
   */
  categories?: {
    title: string
    tiles: CategoryTileModel[]
    action?: { label: string; href: string }
  }
  /**
   * The editor's deals only — a deal has no backend source. `cta` is the
   * label under each one (SF 28).
   */
  deals?: { title: string; deals: DealModel[]; cta?: string }
  /** Always `image-full` on the home page: the band runs the full bleed. */
  story?: StoryBlockModel
  whyUs?: { title: string; cards: WhyUsCardModel[] }
  /**
   * The editor's product grid only. With none, the page's product shelf is
   * the shopper's `home_personalized` one (SF 24), which the backend fills
   * with its newest products when it has nothing personal to serve.
   */
  accessories?: {
    title: string
    description?: string
    products: ProductTileModel[]
  }
  app?: {
    title: string
    text: string
    image: MediaImage
    apps: { appStoreHref?: string; playHref?: string }
  }
  /**
   * B641: the editor's newsletter section, drawn in the sign-up's place;
   * absent, the built-in sign-up is drawn.
   */
  newsletter?: SectionOf<'newsletter'>
}

/** At most this many of the shop's top-level categories are tiled (SF 25). */
export const MAX_HOME_CATEGORIES = 12

/**
 * A category tile's image: its first published product's thumbnail, at the
 * size the resolver gives the same tile on a composed page
 * (`pages/resolver.ts`, `THUMBNAIL_WIDTH` × `THUMBNAIL_HEIGHT`).
 */
const TILE_IMAGE = { width: 1200, height: 1500 }

/**
 * The shop's top-level categories as tiles, in the shop's order (SF 25,
 * W45): at most `MAX_HOME_CATEGORIES`, each linking to its page
 * (`/<lang>/c/<slug|id>`, SF 1). A category with no photo has no tile —
 * Baymard L15, and the resolver's rule.
 */
export function homeCategoryTiles(
  tree: readonly CategoryNode[],
  thumbnails: Readonly<Record<string, string>>,
  lang: string
): CategoryTileModel[] {
  return tree.slice(0, MAX_HOME_CATEGORIES).flatMap(node => {
    const src = thumbnails[node.id]
    if (!src) return []
    return [
      {
        title: node.name,
        href: `/${lang}/c/${node.slug || node.id}`,
        image: { src, alt: node.name, ...TILE_IMAGE },
      },
    ]
  })
}

/**
 * The hero when the editor placed none (SF 25): one slide with the store's
 * name and slogan over the app's own photo (SF 16), its call to action on the
 * shop's first category. A shop with no category has nowhere to send it, so
 * the slide has none; a shop with no name has no slide.
 *
 * SF 28 (DB-Q1): while bookings are offered the slide leads with "Book an
 * appointment", to the services page, and the category's call to action
 * follows it in the quieter style.
 */
function storeHero(
  lang: string,
  sources: HomeSources,
  tiles: readonly CategoryTileModel[],
  copy: HomeCopy
): HeroSlide[] {
  if (!sources.storeName) return []
  const first = tiles[0]
  const booking = (sources.services ?? []).length > 0
  const shop = first
    ? [
        {
          label: copy.heroCta,
          href: first.href,
          ...(booking ? { variant: 'inverse' as const } : {}),
        },
      ]
    : []
  return [
    {
      // SF 28 (DB-Q9): a salon, CC0 (`sf-phase-28…/docs/image-licences.md`).
      image: stockPhoto('salon-hero'),
      title: sources.storeName,
      ...(sources.slogan ? { text: sources.slogan } : {}),
      ctas: booking
        ? [{ label: copy.bookCta, href: `/${lang}/book` }, ...shop]
        : shop,
      align: 'start',
      tone: 'light',
    },
  ]
}

/**
 * The home document's fixed-section blocks and what resolved for them
 * (SF Phase 14 §5). The blocks come from `loadHomeZones`, already pruned to
 * what could be drawn.
 */
export interface HomeSections {
  blocks: SectionModel[]
  resolved: ResolvedData
}

/**
 * Each fixed section, from the block of its kind in the home document (SF
 * Phase 14 §5, "Fixed sections, CMS first"). The first block of a kind wins —
 * it is the one the editor sees on top.
 *
 * SF 25: a section the editor did not fill keeps what the model already has —
 * the store-name hero and the shop's categories — or is not drawn. An
 * editor's category rail replaces the shop's categories whole: its title, and
 * an action only if it names one. A grid with no title is headed
 * `productsTitle`.
 */
export function applyHomeSections(
  model: HomeSceneModel,
  { blocks, resolved }: HomeSections,
  copy: Partial<HomeCopy> = {}
): HomeSceneModel {
  const c = { ...defaultHomeCopy, ...copy }
  const hero = heroFromBlock(blockOfKind(blocks, 'hero-carousel'), resolved)
  const events =
    eventsFromBlock(blockOfKind(blocks, 'events'), resolved) ?? model.events
  const support =
    supportFromBlock(blockOfKind(blocks, 'support-grid'), resolved) ??
    model.support
  const categories =
    categoriesFromBlock(blockOfKind(blocks, 'category-rail'), resolved) ??
    model.categories
  const dealBlock = dealsFromBlock(
    blockOfKind(blocks, 'deal-carousel'),
    resolved
  )
  const deals = dealBlock ? { ...dealBlock, cta: c.dealCta } : model.deals
  const story =
    storyFromBlock(blockOfKind(blocks, 'story'), resolved) ?? model.story
  const whyUs =
    whyUsFromBlock(blockOfKind(blocks, 'why-us'), resolved) ?? model.whyUs
  const grid = accessoriesFromBlock(
    blockOfKind(blocks, 'product-grid'),
    resolved
  )
  const accessories = grid
    ? { title: grid.title ?? c.productsTitle, products: grid.products }
    : model.accessories
  const app =
    appFromBlock(blockOfKind(blocks, 'app-promo'), resolved) ?? model.app
  const newsletter =
    newsletterFromBlock(blockOfKind(blocks, 'newsletter'), resolved) ??
    model.newsletter

  return {
    locale: model.locale,
    hero: hero ?? model.hero,
    ...(model.booking ? { booking: model.booking } : {}),
    ...(events ? { events } : {}),
    ...(support ? { support } : {}),
    ...(categories ? { categories } : {}),
    ...(deals ? { deals } : {}),
    ...(story ? { story } : {}),
    ...(whyUs ? { whyUs } : {}),
    ...(accessories ? { accessories } : {}),
    ...(app ? { app } : {}),
    ...(newsletter ? { newsletter } : {}),
  }
}

/**
 * The pure half of the seam: the shop's sources in, one model out.
 * `loadHomeData` is this function plus the requests, so the mapping is
 * testable without them.
 */
export function toHomeSceneModel(
  lang: string,
  sources: HomeSources = {},
  copy: Partial<HomeCopy> = {},
  sections?: HomeSections
): HomeSceneModel {
  const c = { ...defaultHomeCopy, ...copy }
  const tiles = sources.categoryTiles ?? []

  const services = sources.services ?? []
  const model: HomeSceneModel = {
    locale: lang,
    hero: storeHero(lang, sources, tiles, c),
    ...(services.length > 0
      ? {
          booking: {
            title: c.bookingTitle,
            text: c.bookingText,
            services,
            action: { label: c.bookingAll, href: `/${lang}/book` },
          },
        }
      : {}),
    ...(tiles.length > 0
      ? { categories: { title: c.categoriesTitle, tiles } }
      : {}),
  }

  return sections ? applyHomeSections(model, sections, copy) : model
}

/**
 * The shop's top-level categories as tiles (SF 25). The tree and the photos
 * are both kept across requests under `commerce/catalogue`, so a warm home
 * page reads neither. A read that fails costs the rail, never the page.
 */
async function loadCategoryTiles(lang: string): Promise<CategoryTileModel[]> {
  const tree = await getCategoryTree()
  if (tree.status !== 'success') return []
  const top = tree.value.slice(0, MAX_HOME_CATEGORIES)
  if (top.length === 0) return []
  const thumbnails = await getCategoryThumbnails(top.map(node => node.id))
  if (thumbnails.status !== 'success') return []
  return homeCategoryTiles(top, thumbnails.value, lang)
}

/** At most this many services in the home page's booking band (SF 28). */
export const MAX_HOME_SERVICES = 6

/**
 * SF 28: the band's services, while bookings are offered; none otherwise, or
 * when the menu cannot be read — the page then leads with products, as before.
 */
async function loadHomeServices(lang: string): Promise<ServiceLinkModel[]> {
  if (!(await bookingsOffered())) return []
  const read = await loadServiceLinks(lang, { limit: MAX_HOME_SERVICES })
  return read.ok ? read.services : []
}

/**
 * Loads everything the home page shows for `lang`. Each read is allowed to
 * fail: a store whose settings are unreachable gets no store-name hero, one
 * whose categories cannot be read gets no category rail, and one whose
 * services cannot be read gets no booking band — never an error page.
 */
export async function loadHomeData(
  lang: string,
  copy: Partial<HomeCopy> = {}
): Promise<HomeSceneModel> {
  const [settings, categoryTiles, services] = await Promise.all([
    getStoreSettings(lang),
    loadCategoryTiles(lang),
    loadHomeServices(lang),
  ])
  const value = settings.isOk() ? settings.value.data.value : undefined
  return toHomeSceneModel(
    lang,
    {
      ...(value?.storeName ? { storeName: value.storeName } : {}),
      ...(value?.slogan ? { slogan: value.slogan } : {}),
      categoryTiles,
      ...(services.length > 0 ? { services } : {}),
    },
    copy
  )
}
