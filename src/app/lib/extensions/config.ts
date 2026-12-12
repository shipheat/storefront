import { configPropFromEnv, getCheckoutConfig } from '@paakd/config'

/**
 * config.ts — what the storefront's extension pieces read from Pkl (Phase
 * 131): the sandbox domain, the frame's ancestors, the entitlement and the
 * session secret the preview is sealed with. A config that cannot be read is
 * "no sandbox": nothing loads.
 */
export interface ExtensionConfig {
  shopId: string
  sandboxDomain: string
  frameAncestors: string[]
  entitled: boolean
  sealPassword: string
  /** The shop's assets origin, for the checkout CSP's img-src. */
  assetsOrigin: string
}

export async function extensionConfig(): Promise<ExtensionConfig> {
  try {
    const config = await getCheckoutConfig(configPropFromEnv())
    return {
      shopId: '',
      sandboxDomain: config.extensionSandboxDomain ?? '',
      frameAncestors: [...(config.extensionFrameAncestors ?? [])],
      entitled: config.entitlements?.extensions === true,
      sealPassword: config.secureCookiePassword ?? '',
      assetsOrigin: config.assetsPath ?? '',
    }
  } catch {
    return {
      shopId: '',
      sandboxDomain: '',
      frameAncestors: [],
      entitled: false,
      sealPassword: '',
      assetsOrigin: '',
    }
  }
}
