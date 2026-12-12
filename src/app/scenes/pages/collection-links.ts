import 'server-only'

import type { SectionModel } from '@paakd/design'
import { readCollectionLanding } from './collection-landing'

/**
 * collection-links.ts — B689 (owner, 2026-10-20: prefer not linking to a page
 * that does not exist). A button the editor pointed at a collection the shop
 * does not have is not drawn: paris's home page said "Shop nieuw binnen" and
 * led to a collection page anchored to the seed's `col_placeholder`.
 *
 * Only buttons are checked — a section's `cta` and `ctas`, at any depth (a
 * carousel's slides) — and only links to a collection, which the storefront
 * can tell exists: `/collections/<handle>` or `/co/<handle>`, with or without
 * the locale. A collection that could not be read keeps its button: an outage
 * is not a missing collection.
 */

const COLLECTION_LINK =
  /^(?:\/[a-z]{2}(?:-[A-Z]{2})?)?\/(?:collections|co)\/([^/?#]+)\/?(?:[?#].*)?$/

/** The collection handle `href` links to, or undefined for any other link. */
export function collectionHandleOf(href: string): string | undefined {
  const match = COLLECTION_LINK.exec(href)
  if (!match?.[1]) return undefined
  try {
    return decodeURIComponent(match[1])
  } catch {
    return match[1]
  }
}

type Json = unknown

const hrefOf = (link: Json): string | undefined => {
  const href = (link as { href?: unknown } | null)?.href
  return typeof href === 'string' ? href : undefined
}

/** Every button href in `value`, at any depth. */
function buttonHrefs(value: Json, into: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) buttonHrefs(item, into)
    return into
  }
  if (value === null || typeof value !== 'object') return into
  for (const [key, child] of Object.entries(value)) {
    if (key === 'cta') {
      const href = hrefOf(child)
      if (href) into.push(href)
    } else if (key === 'ctas' && Array.isArray(child)) {
      for (const link of child) {
        const href = hrefOf(link)
        if (href) into.push(href)
      }
    }
    buttonHrefs(child, into)
  }
  return into
}

/** `value` without the buttons whose href `dead` says leads nowhere. */
function withoutDeadButtons<T>(value: T, dead: (href: string) => boolean): T {
  if (Array.isArray(value)) {
    return value.map(item => withoutDeadButtons(item, dead)) as T
  }
  if (value === null || typeof value !== 'object') return value
  const out: Record<string, unknown> = {}
  for (const [key, child] of Object.entries(value)) {
    if (key === 'cta') {
      const href = hrefOf(child)
      if (href && dead(href)) continue
    }
    if (key === 'ctas' && Array.isArray(child)) {
      out[key] = child
        .filter(link => {
          const href = hrefOf(link)
          return !(href && dead(href))
        })
        .map(link => withoutDeadButtons(link, dead))
      continue
    }
    out[key] = withoutDeadButtons(child, dead)
  }
  return out as T
}

/**
 * The handles, among the collections `sections`' buttons link to, that the
 * shop does not have: no page at `/collections/<handle>`, a page anchored to
 * nothing, or to a collection that is not there.
 */
export async function missingCollectionHandles(
  sections: readonly SectionModel[],
  locale: string
): Promise<Set<string>> {
  const handles = new Set(
    buttonHrefs(sections).flatMap(href => {
      const handle = collectionHandleOf(href)
      return handle ? [handle] : []
    })
  )
  const missing = new Set<string>()
  await Promise.all(
    Array.from(handles, async handle => {
      // A check that throws keeps the button, and never costs the page.
      const read = await readCollectionLanding(handle, locale).catch(
        () => undefined
      )
      if (read?.status === 'success' && read.value === null) {
        missing.add(handle)
      }
    })
  )
  return missing
}

/** `sections` without their buttons to a collection in `missing`. */
export function withoutButtonsTo(
  sections: SectionModel[],
  missing: ReadonlySet<string>
): SectionModel[] {
  if (missing.size === 0) return sections
  return withoutDeadButtons(sections, href => {
    const handle = collectionHandleOf(href)
    return handle !== undefined && missing.has(handle)
  })
}
