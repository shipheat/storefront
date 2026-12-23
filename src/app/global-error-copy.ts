/**
 * global-error-copy.ts — the words of `global-error.tsx` (SF 17 task 7).
 *
 * That page replaces the root layout when it fails, so no translation provider
 * reaches it: it keeps its own table, one entry for every locale in
 * `i18n.json` (`global-error.spec.tsx` holds the two in step). A sibling
 * module, because a Next.js special file exports its component alone.
 */
export interface GlobalErrorWords {
  title: string
  body: string
  retry: string
  home: string
  reference: string
}

const english: GlobalErrorWords = {
  title: 'Something went wrong',
  body: 'Please try again.',
  retry: 'Try again',
  home: 'Home',
  reference: 'Reference',
}

export const globalErrorCopy: Record<string, GlobalErrorWords> = {
  'en-GB': english,
  'en-US': english,
  'de-DE': {
    title: 'Etwas ist schiefgelaufen',
    body: 'Bitte versuche es erneut.',
    retry: 'Erneut versuchen',
    home: 'Startseite',
    reference: 'Referenz',
  },
  'nl-NL': {
    title: 'Er is iets misgegaan',
    body: 'Probeer het opnieuw.',
    retry: 'Opnieuw proberen',
    home: 'Startpagina',
    reference: 'Referentie',
  },
}

/** The URL's locale when the table has it, else the shop's default. */
export const globalErrorLocale = (pathname: string): string => {
  const segment = pathname.split('/')[1] ?? ''
  return segment in globalErrorCopy ? segment : 'en-GB'
}
