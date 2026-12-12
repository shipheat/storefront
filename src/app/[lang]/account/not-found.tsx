import createTranslation from 'next-translate/createTranslation'

/**
 * `notFound()` below an account page — another customer's order id, an order
 * that does not exist — is answered here, inside the account layout (SF 3).
 * Without this boundary the nearest one was the root 404, above even the
 * locale layout: the account shell and the consent gate were torn down in
 * the middle of the navigation back from login, and React lost a node doing
 * it ("removeChild … not a child of this node", "This page couldn't load").
 * Here the menu stays, and the customer can pick another page from it.
 */
export default function AccountNotFound() {
  const { t } = createTranslation('account-shell')
  return (
    <section
      data-testid="account-not-found"
      className="flex flex-col gap-2 py-8"
    >
      <h2 className="text-h4">{t('notFound.heading')}</h2>
      <p className="text-body text-muted-foreground">{t('notFound.body')}</p>
    </section>
  )
}
