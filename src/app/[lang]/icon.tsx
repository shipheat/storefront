import { brandColour, getDesignSettings, getStoreName } from '@paakd/actions'
import { ImageResponse } from 'next/og'

export const size = {
  width: 32,
  height: 32,
}

/** Near-black, for a shop whose colour cannot be read. It was the theme's
 * primary until DS 25 made that indigo; the icon keeps it (a branding choice
 * left as it was). */
const FALLBACK = '#151618'

export default async function Icon({
  params,
}: {
  params: Promise<{ lang: string }>
}) {
  const { lang } = await params
  const designSettings = await getDesignSettings()
  const storeName = await getStoreName(lang)
  // B907: the design's colour is the brand colour (DB-Q5). The setting's own
  // is no longer on the Brand screen, so the merchant could not change it.
  const primaryColor = designSettings.isOk()
    ? designSettings.value.data.value.primaryColor
    : ''

  return new ImageResponse(
    <div
      style={{
        fontSize: 34,
        background: brandColour(primaryColor) ?? FALLBACK,
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'white',
        borderRadius: '50%',
      }}
    >
      {storeName[0].toLowerCase()}
    </div>,
    {
      ...size,
    }
  )
}
