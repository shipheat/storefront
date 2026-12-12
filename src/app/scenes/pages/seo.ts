import type { MediaImage, SeoModel } from '@paakd/design'
import { isShopAsset, shopImage } from '@paakd/design/image-cdn'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { URL } from 'node:url'

/**
 * seo.ts — a composed page's `generateMetadata` (SF Phase 1, task 3).
 *
 * `toMetadata` turns the `shared.seo` component (`SeoModel`, via
 * `toSeoModel`) into Next `Metadata`, each field falling back to the page's
 * own on its own: a title, a description, an image and the page's path. The
 * landing route, the category and collection routes and the blog all call it.
 *
 * URLs. Next resolves a relative URL against `metadataBase` and, without one,
 * against `http://localhost:3000` — a canonical nobody can reach. The
 * storefront serves many shops from one build and has no configured public
 * URL, so the origin is the request's own (`requestOrigin`). Without an
 * origin only absolute URLs are emitted: the editor's canonical, an absolute
 * image.
 *
 * No `alternates.languages`: a page exists in the locales an editor has
 * translated it into, which a read in one locale does not say.
 */

export interface MetadataFallback {
  /** The page's own title (`PageModel.title`, a post's title). */
  title: string
  /** An excerpt, a category description. */
  description?: string
  /** A cover, a hero. */
  image?: MediaImage
  /** Where the page is served under the locale, leading slash: `/pages/summer`. */
  path: string
  /** The route's locale: `en-GB` → canonical `/en-GB/pages/summer`, og `en_GB`. */
  locale: string
  /** `https://shop.example`, from `requestOrigin()`; see the module note. */
  origin?: string
  /** `og:type`. The blog passes `'article'`. */
  type?: 'website' | 'article'
}

const isAbsolute = (url: string) => /^https?:\/\//i.test(url)

/**
 * Phase 154: a social card shows Cloudflare's 1200 px copy of a shop photo, in
 * the original format (a crawler may not read AVIF or WebP). The size declared
 * is the copy's: Cloudflare never enlarges (`fit=scale-down`) and keeps the
 * aspect ratio.
 */
const CARD_WIDTH = 1200

function cardSize(image: MediaImage, url: string) {
  if (!isShopAsset(url) || image.width <= CARD_WIDTH) {
    return { width: image.width, height: image.height }
  }
  return {
    width: CARD_WIDTH,
    height: Math.round((image.height * CARD_WIDTH) / image.width),
  }
}

/** `SeoModel` over the page's own values → Next `Metadata`. */
export function toMetadata(
  seo: SeoModel | undefined,
  fallback: MetadataFallback
): Metadata {
  const title = seo?.title ?? fallback.title
  const description = seo?.description ?? fallback.description
  const image = seo?.image ?? fallback.image
  const usable = (url: string | undefined) =>
    url && (fallback.origin || isAbsolute(url)) ? url : undefined

  const canonical = usable(
    seo?.canonical ?? `/${fallback.locale}${fallback.path}`
  )
  const imageUrl = usable(image?.src)
  const images =
    image && imageUrl
      ? [
          {
            url: shopImage(imageUrl, CARD_WIDTH, { format: 'original' }),
            ...cardSize(image, imageUrl),
            alt: image.alt,
          },
        ]
      : undefined

  return {
    ...(fallback.origin ? { metadataBase: new URL(fallback.origin) } : {}),
    title,
    ...(description ? { description } : {}),
    ...(canonical ? { alternates: { canonical } } : {}),
    openGraph: {
      type: fallback.type ?? 'website',
      title,
      ...(description ? { description } : {}),
      ...(canonical ? { url: canonical } : {}),
      locale: fallback.locale.replace('-', '_'),
      ...(images ? { images } : {}),
    },
    twitter: {
      card: images ? 'summary_large_image' : 'summary',
      title,
      ...(description ? { description } : {}),
      ...(images ? { images: images.map(one => one.url) } : {}),
    },
    ...(seo?.noIndex ? { robots: { index: false, follow: true } } : {}),
  }
}

/** A host header value: a name or address, an optional port, nothing else. */
const HOST = /^[a-z0-9.-]+(:\d{1,5})?$/i

/**
 * The origin the shopper asked for: the host the proxy recorded
 * (`x-original-host`, `proxy.ts`) or the `host` header, over the forwarded
 * protocol — https unless the request says otherwise or is local. Undefined
 * outside a request or for a host header that is not one.
 */
export async function requestOrigin(): Promise<string | undefined> {
  let list: Awaited<ReturnType<typeof headers>>
  try {
    list = await headers()
  } catch {
    return undefined
  }
  const host = (list.get('x-original-host') || list.get('host') || '').trim()
  if (!HOST.test(host)) return undefined
  const forwarded = list.get('x-forwarded-proto')?.split(',')[0]?.trim()
  const local = /^(localhost|127\.0\.0\.1)(:|$)/i.test(host)
  const protocol =
    forwarded === 'http' || forwarded === 'https'
      ? forwarded
      : local
        ? 'http'
        : 'https'
  return `${protocol}://${host}`
}
