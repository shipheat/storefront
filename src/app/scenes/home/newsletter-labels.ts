import type { NewsletterFormLabels } from '@paakd/design'

/**
 * B690: the newsletter form's words in the page's language, from
 * `common.newsletterForm` — the footer's sign-up, the home page's and a CMS
 * newsletter section's. The design's form speaks English without them. What a
 * merchant typed (a section's title and text) is not here, and stays as typed.
 */
export function newsletterFormLabels(
  t: (key: string) => string
): NewsletterFormLabels {
  return {
    email: t('newsletterForm.email'),
    placeholder: t('newsletterForm.placeholder'),
    submit: t('newsletterForm.submit'),
    invalid: t('newsletterForm.invalid'),
    success: t('newsletterForm.success'),
    error: t('newsletterForm.error'),
    consentRequired: t('newsletterForm.consentRequired'),
  }
}
