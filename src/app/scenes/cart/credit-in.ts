import type { getMyStoreCredit } from '@paakd/actions'

/** Show only a positive store-credit balance in the cart's currency. */
export function creditIn(
  credit: Awaited<ReturnType<typeof getMyStoreCredit>>,
  currency: string
): { balanceMinor: number } | undefined {
  if (!credit.ok) return undefined
  const match = credit.balances.find(
    balance => balance.currency === currency.toUpperCase()
  )
  return match && match.balanceMinor > 0
    ? { balanceMinor: match.balanceMinor }
    : undefined
}
