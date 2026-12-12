// @ts-check
const nextTranslate =
  /** @type {typeof import('next-translate-plugin').default} */ (
    /** @type {unknown} */ (require('next-translate-plugin'))
  )

/** @type {import('next').NextConfig} */
const config = {
  output: 'standalone',
  reactStrictMode: true,
  typedRoutes: true,
  cacheComponents: false,
  poweredByHeader: false,
  images: {
    deviceSizes: [640, 828, 1080, 1440, 1920],
    imageSizes: [64, 128, 256, 384],
    formats: ['image/webp'],
    minimumCacheTTL: 31536000,
    remotePatterns: [{ protocol: 'https', hostname: 'assets.*.paakd.com' }],
  },
}

const translated = nextTranslate(config, {
  turbopack: !process.argv.includes('--webpack'),
})
module.exports = { ...translated, i18n: undefined }
