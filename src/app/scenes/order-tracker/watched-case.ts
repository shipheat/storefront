/**
 * watched-case.ts — the returns and claims `/track-order` shows under an order
 * (SF 21, W19). Pure.
 *
 * A guest's read of a case takes the order's proof **and the case's id**
 * (`orders/v1 GetGuestReturn` / `GetGuestClaim`). The id reaches the page two
 * ways: the lookup names the order's returns and claims
 * (`GetOrderResponse.cases`, bug register B313), and the page's own address
 * names one (`?return=…`, `?claim=…`), written when the guest opened it. The
 * id alone opens nothing — the read still needs the number and the email.
 *
 * A case's id has two spellings (DEVIATIONS D9): a create and a read answer it
 * bare, the lookup spells it with its table's prefix, and the reads take
 * either. Here it is always spelled with the prefix, so one case is one case.
 */

export interface WatchedCase {
  kind: 'return' | 'claim'
  id: string
}

const KINDS = ['return', 'claim'] as const

/** The prefix a kind's id wears (`packages/ent/schema/schemaid/prefix.go`). */
const PREFIX: Record<WatchedCase['kind'], string> = {
  return: 'rtn',
  claim: 'clm',
}

const ULID = /^[0-9a-hjkmnp-tv-z]{26}$/

/**
 * The id inside a spelling of it: bare, or with this kind's prefix. Anything
 * else — another kind's prefix included — is not this kind's id.
 */
function ulidOf(kind: WatchedCase['kind'], id: string): string | undefined {
  const prefix = `${PREFIX[kind]}_`
  const bare = id.startsWith(prefix) ? id.slice(prefix.length) : id
  return ULID.test(bare) ? bare : undefined
}

/** The case with its id spelled the one way, or nothing for a bad id. */
function spelled(kind: WatchedCase['kind'], id: string) {
  const ulid = ulidOf(kind, id)
  return ulid ? { kind, id: `${PREFIX[kind]}_${ulid}` } : undefined
}

/** The case a query string names, when it names one. */
export function watchedCaseFrom(search: string): WatchedCase | undefined {
  const query = new globalThis.URLSearchParams(search)
  for (const kind of KINDS) {
    const watched = spelled(kind, query.get(kind) ?? '')
    if (watched) return watched
  }
  return undefined
}

/** The page's address naming this case, and no other. */
export function addressWatching(href: string, watched: WatchedCase): string {
  const url = new globalThis.URL(href)
  for (const kind of KINDS) url.searchParams.delete(kind)
  url.searchParams.set(
    watched.kind,
    spelled(watched.kind, watched.id)?.id ?? watched.id
  )
  return `${url.pathname}${url.search}`
}

/** Whether two cases are one, however each id is spelled. */
export function sameCase(a: WatchedCase, b: WatchedCase): boolean {
  if (a.kind !== b.kind) return false
  const id = ulidOf(a.kind, a.id)
  return id !== undefined && id === ulidOf(b.kind, b.id)
}

/**
 * What the page shows under a found order: the case its address names, first,
 * then the ones the lookup named, in the lookup's order (newest first) — each
 * once. The address still counts when the lookup names nothing: a lookup that
 * could not read the cases answers the order without them.
 */
export function casesToShow(
  listed: WatchedCase[],
  watched?: WatchedCase
): WatchedCase[] {
  const shown: WatchedCase[] = []
  for (const one of watched ? [watched, ...listed] : listed) {
    const known = spelled(one.kind, one.id)
    if (known && !shown.some(other => sameCase(other, known))) {
      shown.push(known)
    }
  }
  return shown
}
