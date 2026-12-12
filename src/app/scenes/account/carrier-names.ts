/**
 * carrier-names.ts — a label's `carrier_code` as a shopper reads it (DS 18).
 *
 * The codes are ours, the ones Phase 72's tracking adapters map
 * (`apps/enterprise/infrastructure/external/tracking/*\/carriers.go`). A code
 * that is not here still reads as words rather than as an identifier.
 */
const NAMES: Record<string, string> = {
  dhl: 'DHL',
  fedex: 'FedEx',
  'royal-mail': 'Royal Mail',
  ups: 'UPS',
  usps: 'USPS',
  // B749: the EU carriers the merchant's manual shipment form lists.
  postnl: 'PostNL',
  dpd: 'DPD',
  gls: 'GLS',
  'dhl-parcel-nl': 'DHL Parcel',
  'dhl-parcel-de': 'DHL Paket',
  bpost: 'bpost',
}

/** A code of ours: lower-case letters, digits, `-` and `_`. */
const CODE = /^[a-z0-9_-]+$/

export function carrierName(code: string | undefined): string | undefined {
  const typed = (code ?? '').trim()
  const key = typed.toLowerCase()
  if (!key) return undefined
  const known = NAMES[key]
  if (known) return known
  // B749: a name staff typed under "Other" reads as they typed it.
  if (!CODE.test(typed)) return typed
  const words = key.replace(/[-_]+/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}
