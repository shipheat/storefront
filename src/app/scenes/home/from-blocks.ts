import type {
  ProductTileModel,
  ResolvedData,
  SectionModel,
  SectionOf,
} from '@paakd/design'
import type { HomeSceneModel } from './adapters'

/**
 * from-blocks.ts — the home page's fixed sections, read from the CMS first
 * (SF Phase 14 §5, "Fixed sections, CMS first").
 *
 * One function per row of the design's table. Each takes the block of its kind
 * from the home document's `sections` zone and answers the section of
 * `HomeSceneModel` it fills, or `undefined` for "the editor did not fill this
 * one". `adapters.ts` then keeps the shop's own hero or categories, or draws
 * nothing there (SF 25): there is no sample content to fall back to.
 *
 * A block that resolved **nothing** counts as absent: a category rail with no
 * resolved category, or a grid with no resolved product, would otherwise draw
 * an empty band in place of the shop's own content. One that partly resolved
 * shows what resolved, exactly as the same block does on a composed page
 * (`commerce-content/product-grid-section.tsx`, `category-rail-section.tsx`).
 *
 * `HomeSceneModel` does not change shape here, and neither `HomeScene` nor any
 * design block is touched: the CMS only decides what goes into the model.
 */

/** The first block of `kind` in the zone — the one the editor sees on top. */
export function blockOfKind<K extends SectionModel['kind']>(
  sections: readonly SectionModel[],
  kind: K
): SectionOf<K> | undefined {
  return sections.find(
    (section): section is SectionOf<K> => section.kind === kind
  )
}

const isKind = <K extends SectionModel['kind']>(
  section: SectionModel | undefined,
  kind: K
): section is SectionOf<K> => section?.kind === kind

export function heroFromBlock(
  section: SectionModel | undefined,
  _resolved: ResolvedData
): HomeSceneModel['hero'] | undefined {
  if (!isKind(section, 'hero-carousel')) return undefined
  return section.slides.length > 0 ? section.slides : undefined
}

/**
 * A row's editor-set fields only. What the editor left empty is not in the
 * answer at all — no line of copy, no link (SF 25: there is no sample one to
 * borrow).
 */
export function eventsFromBlock(
  section: SectionModel | undefined,
  _resolved: ResolvedData
): HomeSceneModel['events'] {
  if (!isKind(section, 'events')) return undefined
  if (section.events.length === 0) return undefined
  return {
    title: section.title,
    events: section.events,
    ...(section.text ? { text: section.text } : {}),
    ...(section.cta?.href ? { cta: { href: section.cta.href } } : {}),
  }
}

export function supportFromBlock(
  section: SectionModel | undefined,
  _resolved: ResolvedData
): HomeSceneModel['support'] | undefined {
  if (!isKind(section, 'support-grid')) return undefined
  return section.items.length > 0 ? section.items : undefined
}

export function categoriesFromBlock(
  section: SectionModel | undefined,
  resolved: ResolvedData
): HomeSceneModel['categories'] {
  if (!isKind(section, 'category-rail')) return undefined
  // The editor's order drives the mapping, and their per-ref overrides win —
  // the rule `category-rail-section.tsx` renders by.
  const tiles = section.refs.flatMap(ref => {
    const category = resolved.categories[ref.categoryId]
    if (!category) return []
    return [
      {
        ...category,
        ...(ref.title ? { title: ref.title } : {}),
        ...(ref.image ? { image: ref.image } : {}),
      },
    ]
  })
  if (tiles.length === 0) return undefined
  return {
    title: section.title,
    tiles,
    ...(section.action?.href
      ? {
          action: {
            label: section.action.label ?? '',
            href: section.action.href,
          },
        }
      : {}),
  }
}

export function dealsFromBlock(
  section: SectionModel | undefined,
  _resolved: ResolvedData
): HomeSceneModel['deals'] | undefined {
  if (!isKind(section, 'deal-carousel')) return undefined
  if (section.deals.length === 0) return undefined
  return { title: section.title, deals: section.deals }
}

export function storyFromBlock(
  section: SectionModel | undefined,
  _resolved: ResolvedData
): HomeSceneModel['story'] | undefined {
  if (!isKind(section, 'story')) return undefined
  // The home page's story runs the full bleed, whichever layout the editor
  // picked for it as a page section (`HomeSceneModel.story`).
  return { ...section.story, layout: 'image-full' }
}

export function whyUsFromBlock(
  section: SectionModel | undefined,
  _resolved: ResolvedData
): HomeSceneModel['whyUs'] | undefined {
  if (!isKind(section, 'why-us')) return undefined
  if (section.cards.length === 0) return undefined
  return { title: section.title, cards: section.cards }
}

/** The products of a grid, by its source — `product-grid-section.tsx`'s rule. */
function productsOf(
  section: SectionOf<'product-grid'>,
  resolved: ResolvedData
): ProductTileModel[] {
  switch (section.source) {
    case 'refs':
      return section.refs.flatMap(ref => {
        const product = resolved.products[ref.productId]
        return product ? [product] : []
      })
    case 'category':
      return section.categoryRef
        ? (resolved.collections[section.categoryRef.categoryId]?.products ?? [])
        : []
    case 'collection':
      return section.collectionRef
        ? (resolved.collections[section.collectionRef.collectionId]?.products ??
            [])
        : []
  }
}

/** A grid's products, and its title when the editor gave it one. */
export interface GridFromBlock {
  title?: string
  products: ProductTileModel[]
}

export function accessoriesFromBlock(
  section: SectionModel | undefined,
  resolved: ResolvedData
): GridFromBlock | undefined {
  if (!isKind(section, 'product-grid')) return undefined
  const products = productsOf(section, resolved).slice(0, section.limit)
  if (products.length === 0) return undefined
  return {
    products,
    ...(section.title ? { title: section.title } : {}),
  }
}

export function appFromBlock(
  section: SectionModel | undefined,
  _resolved: ResolvedData
): HomeSceneModel['app'] | undefined {
  if (!isKind(section, 'app-promo')) return undefined
  return {
    title: section.title,
    text: section.text,
    image: section.image,
    apps: section.apps,
  }
}

/**
 * B641 (owner, 2026-10-20): the editor's newsletter section, drawn in place of
 * the built-in sign-up. A block with no title, no text and no list is empty:
 * the built-in sign-up stays.
 */
export function newsletterFromBlock(
  section: SectionModel | undefined,
  _resolved: ResolvedData
): HomeSceneModel['newsletter'] {
  if (!isKind(section, 'newsletter')) return undefined
  return section.title || section.body || section.listId ? section : undefined
}
