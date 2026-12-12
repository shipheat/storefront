import localFont from 'next/font/local'

import './fonts.css'

/**
 * The storefront's two typefaces, served from this folder (B769, DS 28).
 *
 * `next/font/google` fetched fonts while `next build` ran and failed at random
 * on Next 16.4.1 (vercel/next.js#99114), so every face is a file here: one
 * call per family and subset, each with Google's `unicode-range`, so a page
 * downloads only the subsets its text uses, and only the Latin files are
 * preloaded. `fonts.css` lists each family's subsets as one stack, Latin
 * first, ending with a metric-matched Arial under the family's own name.
 *
 * Inter (text) is the merchant app's files and calls, as Google served them.
 * Poppins (display, DB-Q18) is `@fontsource/poppins` 5.3.0, Latin and Latin
 * Extended at 500 and 600; PROVENANCE.md records each file's sha256.
 * `--font-inter` and `--font-poppins` are what `packages/design`'s theme
 * reads.
 *
 * Licensed under the SIL Open Font License 1.1 (`OFL.txt`).
 */

const interLatin = localFont({
  src: [
    { path: './inter-latin.woff2', weight: '400', style: 'normal' },
    { path: './inter-latin.woff2', weight: '500', style: 'normal' },
    { path: './inter-latin.woff2', weight: '600', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-inter-latin',
  preload: true,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
    },
  ],
})

const interLatinExt = localFont({
  src: [
    { path: './inter-latin-ext.woff2', weight: '400', style: 'normal' },
    { path: './inter-latin-ext.woff2', weight: '500', style: 'normal' },
    { path: './inter-latin-ext.woff2', weight: '600', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-inter-latin-ext',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF',
    },
  ],
})

const interVietnamese = localFont({
  src: [
    { path: './inter-vietnamese.woff2', weight: '400', style: 'normal' },
    { path: './inter-vietnamese.woff2', weight: '500', style: 'normal' },
    { path: './inter-vietnamese.woff2', weight: '600', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-inter-vietnamese',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB',
    },
  ],
})

const interGreek = localFont({
  src: [
    { path: './inter-greek.woff2', weight: '400', style: 'normal' },
    { path: './inter-greek.woff2', weight: '500', style: 'normal' },
    { path: './inter-greek.woff2', weight: '600', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-inter-greek',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0370-0377, U+037A-037F, U+0384-038A, U+038C, U+038E-03A1, U+03A3-03FF',
    },
  ],
})

const interGreekExt = localFont({
  src: [
    { path: './inter-greek-ext.woff2', weight: '400', style: 'normal' },
    { path: './inter-greek-ext.woff2', weight: '500', style: 'normal' },
    { path: './inter-greek-ext.woff2', weight: '600', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-inter-greek-ext',
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+1F00-1FFF' }],
})

const interCyrillic = localFont({
  src: [
    { path: './inter-cyrillic.woff2', weight: '400', style: 'normal' },
    { path: './inter-cyrillic.woff2', weight: '500', style: 'normal' },
    { path: './inter-cyrillic.woff2', weight: '600', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-inter-cyrillic',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value: 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116',
    },
  ],
})

const interCyrillicExt = localFont({
  src: [
    { path: './inter-cyrillic-ext.woff2', weight: '400', style: 'normal' },
    { path: './inter-cyrillic-ext.woff2', weight: '500', style: 'normal' },
    { path: './inter-cyrillic-ext.woff2', weight: '600', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-inter-cyrillic-ext',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F',
    },
  ],
})

const poppinsLatin = localFont({
  src: [
    {
      path: './poppins-500-latin.woff2',
      weight: '500',
      style: 'normal',
    },
    {
      path: './poppins-600-latin.woff2',
      weight: '600',
      style: 'normal',
    },
  ],
  display: 'swap',
  variable: '--font-poppins-latin',
  preload: true,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
    },
  ],
})

const poppinsLatinExt = localFont({
  src: [
    {
      path: './poppins-500-latin-ext.woff2',
      weight: '500',
      style: 'normal',
    },
    {
      path: './poppins-600-latin-ext.woff2',
      weight: '600',
      style: 'normal',
    },
  ],
  display: 'swap',
  variable: '--font-poppins-latin-ext',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF',
    },
  ],
})

/** Every call's `--font-<family>-<subset>` class, for `<html>`. */
export const fontVariables = [
  interLatin.variable,
  interLatinExt.variable,
  interVietnamese.variable,
  interGreek.variable,
  interGreekExt.variable,
  interCyrillic.variable,
  interCyrillicExt.variable,
  poppinsLatin.variable,
  poppinsLatinExt.variable,
].join(' ')
