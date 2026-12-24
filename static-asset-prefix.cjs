// @ts-check
// Phase 167 (TRD-Q35): production build files (/_next/static) are served from
// one R2 host. The image build sets STATIC_ASSET_ORIGIN (an https origin, no
// path) and uploads `.next/static` under `<origin>/<app>/_next/static/` before
// it publishes the image. Unset, every file stays on the page's own origin.
// apps/merchant/static-asset-prefix.cjs is a copy (its image does not carry
// apps/checkout). Change both together.

/**
 * @param {Record<string, string | undefined>} env
 * @returns {string} the validated origin, or '' when the setting is unset
 */
function staticAssetOrigin(env) {
  const origin = env.STATIC_ASSET_ORIGIN ?? ''
  if (origin === '') return ''
  /** @type {URL} */
  let url
  try {
    url = new URL(origin)
  } catch {
    throw new Error(
      `STATIC_ASSET_ORIGIN must be an https origin such as https://static.example.com, not ${JSON.stringify(origin)}`
    )
  }
  if (
    url.protocol !== 'https:' ||
    url.pathname !== '/' ||
    url.search !== '' ||
    url.hash !== '' ||
    url.username !== '' ||
    url.password !== '' ||
    origin !== url.origin
  ) {
    throw new Error(
      `STATIC_ASSET_ORIGIN must be an https origin with no path, query or trailing slash, not ${JSON.stringify(origin)}`
    )
  }
  return origin
}

/**
 * @param {Record<string, string | undefined>} env
 * @param {'storefront' | 'merchant'} app
 * @returns {string | undefined} Next's `assetPrefix`, or undefined
 */
function staticAssetPrefix(env, app) {
  const origin = staticAssetOrigin(env)
  return origin === '' ? undefined : `${origin}/${app}`
}

module.exports = { staticAssetOrigin, staticAssetPrefix }
