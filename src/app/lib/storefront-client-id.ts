/** The public access-key identifier accepted by hosted storefront RPCs. */
export function validStorefrontClientId(url: URL): boolean {
  const ids = url.searchParams.getAll('client_id')
  return ids.length === 1 && /^[0-9a-f]{64}$/.test(ids[0])
}
