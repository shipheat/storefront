import type { CategoryNode } from '@paakd/actions'
import type { MegaMenuPanel } from '@paakd/design'

/** Where a category is served under the locale (`/c/<handle>`, SF 1). */
const categoryHref = (lang: string, node: CategoryNode) =>
  `/${lang}/c/${node.slug || node.id}`

/**
 * The header's worlds from the shop's category tree (SF 23, W33): a top
 * category is a world, its children one column of links. A world without
 * children has no panel and links straight to its page (`MainNav`); every
 * world offers its own page first (Baymard L9). A CMS menu, if one is wanted
 * later, replaces the tree, not this model.
 */
export function toCategoryPanels(
  tree: CategoryNode[],
  lang: string,
  viewAll: (_name: string) => string
): MegaMenuPanel[] {
  return tree.map(top => ({
    id: top.id,
    label: top.name,
    viewAll: { label: viewAll(top.name), href: categoryHref(lang, top) },
    columns:
      top.children.length > 0
        ? [
            {
              links: top.children.map(child => ({
                label: child.name,
                href: categoryHref(lang, child),
              })),
            },
          ]
        : [],
    featured: [],
    footerLinks: [],
  }))
}
