import {
  listActiveCheckoutUIExtensions,
  listActiveStorefrontUIExtensions,
} from '@paakd/actions/extensions'
import { cookies, headers } from 'next/headers'

import { checkoutUIExtensions, storefrontExtensions } from '@app/lib/flags'
import { extensionConfig } from '@app/lib/extensions/config'
import {
  PREVIEW_COOKIE,
  readPreviewCookie,
  sealSandboxPreview,
} from '@app/lib/extensions/preview'
import { sandboxHost, sandboxOrigin } from '@app/lib/extensions/sandbox'

import type {
  ActiveUIExtensionView,
  CheckoutUIExtensionTarget,
  StorefrontUIExtensionTarget,
  UIExtensionTarget,
} from '@paakd/actions/extensions'

export interface UIPlanItem<TTarget extends UIExtensionTarget> {
  id: string
  handle: string
  title?: string
  version?: number
  versionId: string
  target: TTarget
  src: string
  reserveHeight: number
  linkHosts: string[]
  capabilities: string[]
  settings: Record<string, unknown>
  preview: boolean
}

export interface UIPlan<TTarget extends UIExtensionTarget> {
  extensions: UIPlanItem<TTarget>[]
  shop: { currency: string; locale: string; region: string }
  shopHost: string
  assetsDomain: string
}

export type CheckoutUIPlan = UIPlan<CheckoutUIExtensionTarget>
export type CheckoutUIPlanItem = UIPlanItem<CheckoutUIExtensionTarget>
export type StorefrontUIPlan = UIPlan<StorefrontUIExtensionTarget>
export type AnyUIPlan = UIPlan<UIExtensionTarget>
export type AnyUIPlanItem = UIPlanItem<UIExtensionTarget>

export async function loadCheckoutUIPlan(input: {
  locale: string
  currency: string
  region: string
}): Promise<CheckoutUIPlan | null> {
  return loadUIPlanWhen(
    await checkoutUIExtensions(),
    listActiveCheckoutUIExtensions,
    input
  )
}

export async function loadStorefrontUIPlan(input: {
  locale: string
  currency: string
  region: string
}): Promise<StorefrontUIPlan | null> {
  return loadUIPlanWhen(
    await storefrontExtensions(),
    listActiveStorefrontUIExtensions,
    input
  )
}

async function loadUIPlanWhen<TTarget extends UIExtensionTarget>(
  enabled: boolean,
  list: (input: {
    previewToken?: string
  }) => Promise<ActiveUIExtensionView<TTarget>[]>,
  input: { locale: string; currency: string; region: string }
): Promise<UIPlan<TTarget> | null> {
  try {
    if (!enabled) return null
    const config = await extensionConfig()
    const host = sandboxHost(config.shopId, config.sandboxDomain)
    if (!config.entitled || !host) return null
    const preview = await readPreviewCookie(
      (await cookies()).get(PREVIEW_COOKIE)?.value,
      config.sealPassword
    )
    const active = await list(preview ? { previewToken: preview.token } : {})
    if (active.length === 0) return null
    const requestHeaders = await headers()
    const origin = sandboxOrigin(host, requestHeaders)
    const extensions = await Promise.all(
      active.map(async ui => {
        const src = new URL(`/sandbox/${ui.versionId}`, origin)
        if (ui.preview && preview) {
          src.searchParams.set(
            'preview',
            await sealSandboxPreview(
              {
                version: ui.versionId,
                token: preview.token,
                expires: preview.expires,
              },
              config.sealPassword
            )
          )
        }
        return { ...ui, src: src.toString() }
      })
    )
    return {
      extensions,
      shop: {
        currency: input.currency,
        locale: input.locale,
        region: input.region,
      },
      shopHost: requestHeaders.get('host') ?? '',
      assetsDomain: config.assetsOrigin,
    }
  } catch {
    return null
  }
}
