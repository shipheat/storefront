import {
  ASSETS,
  CHECKOUT_SOURCES,
  SANDBOX,
  type CspDirective,
} from './inventory'

/**
 * policy.ts — the checkout's `Content-Security-Policy` (Phase
 * 132, design §9), from `inventory.ts` and nothing else, with a fresh nonce
 * per request. Enforcement retains the observed report-only policy.
 */

export interface CheckoutPolicyInput {
  nonce: string
  /** React's documented debug-stack source; omitted outside development. */
  development?: boolean
  /** `https://<shop>.<sandbox-domain>`, or '' while there is none. */
  sandboxOrigin: string
  /** The shop's assets origin, or ''. */
  assetsOrigin: string
  /**
   * Phase 167: the R2 origin of the build files, or ''. Defaults to the
   * build's `NEXT_PUBLIC_STATIC_ASSET_ORIGIN` ('' when the build had none).
   */
  staticOrigin?: string
}

const hosts = (directive: CspDirective, input: CheckoutPolicyInput): string[] =>
  CHECKOUT_SOURCES.filter(
    entry => entry.directive === directive && !entry.inactive
  )
    .map(entry =>
      entry.source === SANDBOX
        ? input.sandboxOrigin
        : entry.source === ASSETS
          ? input.assetsOrigin
          : entry.source
    )
    .filter(Boolean)

const join = (...parts: (string | string[])[]) =>
  parts.flat().filter(Boolean).join(' ')

export function checkoutPolicy(input: CheckoutPolicyInput): string {
  const staticOrigin =
    input.staticOrigin ?? process.env.NEXT_PUBLIC_STATIC_ASSET_ORIGIN ?? ''
  return [
    "default-src 'self'",
    `script-src ${join("'self'", `'nonce-${input.nonce}'`, "'strict-dynamic'", input.development ? "'unsafe-eval'" : '', 'https:', hosts('script-src', input), staticOrigin)}`,
    `frame-src ${join(hosts('frame-src', input))}`,
    `connect-src ${join("'self'", hosts('connect-src', input))}`,
    `img-src ${join("'self'", 'data:', 'blob:', hosts('img-src', input))}`,
    `style-src ${join("'self'", "'unsafe-inline'", staticOrigin)}`,
    `font-src ${join("'self'", staticOrigin)}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    'report-to csp',
    'report-uri /csp-report',
  ].join('; ')
}

/** 128 random bits, base64: a nonce for one response. */
export function newNonce(): string {
  const bytes = new Uint8Array(16)
  globalThis.crypto.getRandomValues(bytes)
  let text = ''
  for (const byte of Array.from(bytes)) text += String.fromCharCode(byte)
  return btoa(text)
}

/** The checkout's pages: the form, the confirmation, `pay`, `stripe` and
 * `amazon-pay`, under a language. */
export const CHECKOUT_PAGE = /^\/[^/]+\/checkout(?:\/|$)/

/** Where the reports go (`Reporting-Endpoints`). */
export const REPORTING_ENDPOINTS = 'csp="/csp-report"'
