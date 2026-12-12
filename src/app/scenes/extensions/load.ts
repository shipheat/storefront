import { listActiveExtensions } from '@paakd/actions/extensions'
import { templateByVersion } from '@paakd/checkout-extension'
import { cookies, headers } from 'next/headers'

import { extensionConfig } from '@app/lib/extensions/config'
import {
  PREVIEW_COOKIE,
  readPreviewCookie,
  sealSandboxPreview,
} from '@app/lib/extensions/preview'
import { sandboxHost, sandboxOrigin } from '@app/lib/extensions/sandbox'
import { checkoutPixels, storefrontPixels } from '@app/lib/flags'

import { DEVELOPMENT_HELLO_TIMEOUT_MS, type PixelPlan } from './plan'

/**
 * load.ts — the checkout and confirmation pages' read of their pixels (Phase
 * 131). Nothing at all without `checkout.pixels`, the entitlement or a sandbox
 * domain: the page then renders no host. Otherwise one memoised
 * `ListActiveExtensions` (30 s), with the staff member's preview token when
 * their browser holds one.
 */
export async function loadPixelPlan(input: {
  locale: string
  currency: string
  region: string
}): Promise<PixelPlan | null> {
  return loadPixelPlanWhen(await checkoutPixels(), input)
}

export async function loadStorefrontPixelPlan(input: {
  locale: string
}): Promise<PixelPlan | null> {
  const region = input.locale.split('-')[1]?.toUpperCase() ?? ''
  return loadPixelPlanWhen(await storefrontPixels(), {
    locale: input.locale,
    currency: 'EUR',
    region,
  })
}

async function loadPixelPlanWhen(
  enabled: boolean,
  input: { locale: string; currency: string; region: string }
): Promise<PixelPlan | null> {
  try {
    if (!enabled) return null
    const config = await extensionConfig()
    const host = sandboxHost(config.shopId, config.sandboxDomain)
    if (!config.entitled || !host) return null

    const preview = await readPreviewCookie(
      (await cookies()).get(PREVIEW_COOKIE)?.value,
      config.sealPassword
    )
    const active = await listActiveExtensions(
      preview ? { previewToken: preview.token } : {}
    )
    if (active.length === 0) return null

    const origin = sandboxOrigin(host, await headers())
    const pixels = await Promise.all(
      active.map(async pixel => {
        const src = new URL(`/sandbox/${pixel.versionId}`, origin)
        if (pixel.preview && preview) {
          src.searchParams.set(
            'preview',
            await sealSandboxPreview(
              {
                version: pixel.versionId,
                token: preview.token,
                expires: preview.expires,
              },
              config.sealPassword
            )
          )
        }
        return {
          id: pixel.id,
          handle: pixel.handle,
          versionId: pixel.versionId,
          category: pixel.category,
          runtime: pixel.runtime,
          template: pixel.template,
          settings: pixel.settings,
          src: src.toString(),
          cookies: templateByVersion(pixel.template)?.cookies ?? [],
          preview: pixel.preview,
        }
      })
    )
    return {
      pixels,
      shop: {
        currency: input.currency,
        locale: input.locale,
        region: input.region,
      },
      outcomesUrl: '/api/extension-outcomes',
      ...(process.env.NODE_ENV === 'development'
        ? { helloTimeoutMs: DEVELOPMENT_HELLO_TIMEOUT_MS }
        : {}),
    }
  } catch {
    return null
  }
}

export { sandboxOrigin }
