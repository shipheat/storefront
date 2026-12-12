import type { I18n, Paths, Translate } from 'next-translate'

export interface TranslationsKeys {
  common: Paths<
    | typeof import('./locales/en-GB/common.json')
    | typeof import('./locales/nl-NL/common.json')
    | typeof import('./locales/en-US/common.json')
    | typeof import('./locales/de-DE/common.json')
  >
  home: Paths<
    | typeof import('./locales/en-GB/home.json')
    | typeof import('./locales/nl-NL/home.json')
    | typeof import('./locales/en-US/home.json')
    | typeof import('./locales/de-DE/home.json')
  >
  register: Paths<
    | typeof import('./locales/en-GB/register.json')
    | typeof import('./locales/nl-NL/register.json')
    | typeof import('./locales/en-US/register.json')
    | typeof import('./locales/de-DE/register.json')
  >
}

export interface TypeSafeTranslate<Namespace extends keyof TranslationsKeys>
  extends Omit<I18n, 't'> {
  t: {
    (
      key: TranslationsKeys[Namespace],
      ...rest: Tail<Parameters<Translate>>
    ): string
    <T extends string>(template: TemplateStringsArray): string
  }
}

declare module 'next-translate/useTranslation' {
  export default function useTranslation<
    Namespace extends keyof TranslationsKeys,
  >(namespace: Namespace): TypeSafeTranslate<Namespace>
}

declare module 'next-translate/createTranslation' {
  export default function useTranslation<
    Namespace extends keyof TranslationsKeys,
  >(namespace: Namespace): TypeSafeTranslate<Namespace>
}
