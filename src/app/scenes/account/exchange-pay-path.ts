/** The local account hand-off endpoint redirects to protected hosted payment. */
export function exchangePayPath(lang: string, exchangeId: string): string {
  return `/${lang}/account/exchanges/${encodeURIComponent(exchangeId)}/pay`
}
