import { getStoreName, getThemeStyle } from '@paakd/actions'
import type { Metadata } from 'next'
import createTranslation from 'next-translate/createTranslation'
import { NuqsAdapter } from 'nuqs/adapters/next/app'
import { type ReactNode, use } from 'react'
import { fontVariables } from './fonts'
import { pageLang } from './lib/request-lang'
import './globals.css'

// Served from `./fonts`, not fetched from Google at build time (B769).
interface RootLayoutProps {
  children: ReactNode
  params: Promise<Record<string, string>>
}

/**
 * SF 17: the store's name, and the template every page's own title is shown
 * in ("Checkout · Store"), rather than a fixed English "Storefront".
 */
export async function generateMetadata(): Promise<Metadata> {
  // B577: the request's own language, not whatever the translations hold.
  const lang = (await pageLang()) ?? createTranslation('common').lang
  const storeName = await getStoreName(lang)
  return {
    title: { default: storeName, template: `%s · ${storeName}` },
  }
}

export default function RootLayout({ children }: RootLayoutProps) {
  // B577: this layout gets no `lang` param, and next-translate fills its
  // segment with the default locale. `<html lang>` is the language of the page
  // this request renders, from the proxy's headers; the translations' only
  // when the request names none (a path outside the locales).
  const fallbackLang = createTranslation('common').lang
  const lang = use(pageLang()) ?? fallbackLang
  const themeStyle = use(getThemeStyle())

  return (
    <html lang={lang as string} style={themeStyle} className={fontVariables}>
      {/* SF 4: the customer and the session refresh live in the locale
          layout's store (`SessionRefresh`), not in a provider here. */}
      <NuqsAdapter>
        <body className="font-sans">
          {children}
          <div id="modal-root" />
        </body>
      </NuqsAdapter>
    </html>
  )
}
