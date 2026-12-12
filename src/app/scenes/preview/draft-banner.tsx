import createTranslation from 'next-translate/createTranslation'

/**
 * DraftBanner tells an editor they are looking at drafts (Phase 58) and
 * gives them the way out. Plain markup on purpose: DS Phase 7 owns the
 * designed component; this is the storefront's own, until then.
 */
export default function DraftBanner({ lang }: { lang: string }) {
  // SF 17: the editor's language, from `common`.
  const { t } = createTranslation('common')
  return (
    <div
      role="status"
      // SF 16 task 7: the theme's info colour, not a fixed sky blue.
      className="w-full bg-info px-4 py-2 text-center text-body-sm text-info-foreground"
    >
      {t('preview.draft')}{' '}
      <a href={`/${lang}/preview/exit`} className="underline">
        {t('preview.exit')}
      </a>
    </div>
  )
}
