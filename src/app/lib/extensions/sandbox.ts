import { createHash, randomBytes } from 'node:crypto'

import type { ExtensionRequestContext } from '@paakd/actions/extensions'

import i18n from '../../../../i18n.json'

/**
 * sandbox.ts — the pieces of the sandbox document (Phase 131, design §2):
 * which host it answers on, its CSP, and its HTML. Pure, so the route stays a
 * few lines and the specs read every header.
 */

/** A version id as `extensions/v1` writes it. */
export const VERSION_ID = /^exv_[0-7][0-9a-hjkmnp-tv-z]{25}$/

/** The shop's sandbox host, or '' when there is no sandbox domain yet. */
export function sandboxHost(shopId: string, sandboxDomain: string): string {
  if (!shopId || !sandboxDomain) return ''
  return `${shopId}.${sandboxDomain}`.toLowerCase()
}

/** The host a request named, without its port: the forwarded host, the
 * Host header, or the URL's. */
export function requestHost(
  headers: { get(name: string): string | null },
  url?: string
): string {
  const raw =
    headers.get('x-forwarded-host') ||
    headers.get('host') ||
    (url ? new URL(url).host : '')
  return (raw.split(',')[0] ?? '').trim().toLowerCase().replace(/:\d+$/, '')
}

/**
 * What a route the proxy does not run on (the sandbox document, the outcome
 * beacon) tells the storefront client about its request: the proxy's
 * `x-sitepath`, `x-locale` and `x-region` are missing there, and the client
 * refuses a call without them. Neither answer depends on a language, so the
 * default one is named, as the sitemap does.
 */
export function outsideProxyRequest(request: {
  headers: { get(name: string): string | null }
  url: string
}): ExtensionRequestContext {
  const [locale = 'en', region = 'GB'] = i18n.defaultLocale.split('-')
  return {
    host: requestHost(request.headers, request.url),
    sitePath: new URL(request.url).pathname,
    locale,
    region,
  }
}

export interface SandboxPolicy {
  nonce: string
  /** Frame mode: the template's script hosts. */
  scriptHosts: string[]
  /** fetch / sendBeacon / WebSocket, and images. */
  connectHosts: string[]
  frameAncestors: string[]
}

const list = (hosts: string[]): string =>
  hosts.length ? Array.from(new Set(hosts)).join(' ') : "'none'"

/** The document's CSP (design §2): nothing but its nonce'd scripts, a blob:
 * worker, the declared hosts, and its own framers. */
export function sandboxCsp(policy: SandboxPolicy): string {
  const scripts = [
    `'nonce-${policy.nonce}'`,
    ...Array.from(new Set(policy.scriptHosts)),
  ]
  return [
    "default-src 'none'",
    `script-src ${scripts.join(' ')}`,
    'worker-src blob:',
    `connect-src ${list(policy.connectHosts)}`,
    `img-src ${list(policy.connectHosts)}`,
    `frame-ancestors ${list(policy.frameAncestors)}`,
    "base-uri 'none'",
    "form-action 'none'",
    'sandbox allow-scripts',
  ].join('; ')
}

/** The headers every sandbox document carries (design §2). */
export function sandboxHeaders(
  policy: SandboxPolicy,
  preview: boolean
): Record<string, string> {
  return {
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy': sandboxCsp(policy),
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
    'permissions-policy':
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=()',
    'cache-control': preview ? 'no-store' : 'private, max-age=300',
  }
}

export const newNonce = (): string => randomBytes(16).toString('base64')

/** Lower-case hex SHA-256, as the server records a version's code. */
export const sha256Hex = (bytes: Uint8Array): string =>
  createHash('sha256').update(bytes).digest('hex')

/**
 * An inline script ends at `</script` and parses differently after `<!--`;
 * both are broken up the way a string or a regular expression still reads
 * them (`<\/script`, `<\!--`). Every other `<` stays: a `\u003c` outside a
 * literal is a syntax error, and the shell compares with `<` (task 19).
 */
export const inline = (source: string): string =>
  source.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')

/** A worker-mode document: the shell (with the runtime inside) and the code,
 * base64-encoded, so nothing in the code can end its element. */
export function workerDocument(input: {
  nonce: string
  shell: string
  code: Uint8Array
}): string {
  const code = Buffer.from(input.code).toString('base64')
  return (
    '<!doctype html><html><head><meta charset="utf-8"><title></title></head><body>' +
    '<script type="application/json" id="paakd-sandbox">{"mode":"worker"}</script>' +
    `<script type="application/octet-stream" id="code">${code}</script>` +
    `<script nonce="${input.nonce}">${inline(input.shell)}</script>` +
    '</body></html>'
  )
}

/** A frame-mode document: the shell, then the template's own script. */
export function frameDocument(input: {
  nonce: string
  shell: string
  template: string
}): string {
  return (
    '<!doctype html><html><head><meta charset="utf-8"><title></title></head><body>' +
    '<script type="application/json" id="paakd-sandbox">{"mode":"frame"}</script>' +
    `<script nonce="${input.nonce}">${inline(input.shell)}</script>` +
    `<script nonce="${input.nonce}">${inline(input.template)}</script>` +
    '</body></html>'
  )
}

/** `https://<sandbox host>`, or the page's own scheme and port in
 * development (`http://<shop>.sandbox.localhost:3000`). */
export function sandboxOrigin(
  host: string,
  incoming: { get(name: string): string | null }
): string {
  if (!host) return ''
  const proto = incoming.get('x-forwarded-proto') === 'http' ? 'http' : 'https'
  const pageHost =
    incoming.get('x-forwarded-host') || incoming.get('host') || ''
  const port = /:(\d+)$/.exec(pageHost)?.[1]
  const local = host.endsWith('.localhost')
  const scheme = local ? (proto === 'https' && !port ? 'https' : 'http') : proto
  return `${scheme}://${host}${local && port ? `:${port}` : ''}`
}
