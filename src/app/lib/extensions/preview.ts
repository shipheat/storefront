import { sealData, unsealData } from 'iron-session'

/**
 * preview.ts — staff previewing a draft pixel (Phase 131, design §8).
 *
 * The merchant app opens `/<lang>/checkout?extension_preview=<token>`; the
 * proxy trades the token once for `paakd_ext_preview`, a sealed, httpOnly,
 * 30-minute cookie on the shop's host, and redirects without the query. The
 * page lists its pixels with that token. The sandbox host never sees the
 * cookie, so each previewed frame's URL carries `?preview=<sealed>` —
 * `{ version, token, expires }`, sealed with the storefront's session secret —
 * which only the sandbox route can open.
 */

export const PREVIEW_COOKIE = 'paakd_ext_preview'
export const PREVIEW_QUERY = 'extension_preview'
/** 30 minutes, as the server keeps the token. */
export const PREVIEW_TTL_SECONDS = 30 * 60

const TOKEN = /^[A-Za-z0-9_-]{16,64}$/

export interface PreviewCookie {
  token: string
  expires: number
}

export interface SandboxPreview {
  version: string
  token: string
  expires: number
}

export const validToken = (token: string | null | undefined): token is string =>
  typeof token === 'string' && TOKEN.test(token)

export async function sealPreviewCookie(
  token: string,
  password: string,
  now = Date.now()
): Promise<string> {
  return sealData(
    {
      token,
      expires: now + PREVIEW_TTL_SECONDS * 1000,
    } satisfies PreviewCookie,
    { password, ttl: PREVIEW_TTL_SECONDS }
  )
}

export async function readPreviewCookie(
  sealed: string | undefined,
  password: string,
  now = Date.now()
): Promise<PreviewCookie | null> {
  if (!sealed || !password) return null
  try {
    const value = await unsealData<PreviewCookie>(sealed, {
      password,
      ttl: PREVIEW_TTL_SECONDS,
    })
    return validToken(value?.token) && value.expires > now ? value : null
  } catch {
    return null
  }
}

/** The `?preview=` value for one previewed frame. */
export async function sealSandboxPreview(
  preview: SandboxPreview,
  password: string
): Promise<string> {
  return sealData(preview, { password, ttl: PREVIEW_TTL_SECONDS })
}

/** The route's side: the preview for this version, or null. */
export async function openSandboxPreview(
  sealed: string | null,
  version: string,
  password: string,
  now = Date.now()
): Promise<SandboxPreview | null> {
  if (!sealed || !password) return null
  try {
    const value = await unsealData<SandboxPreview>(sealed, {
      password,
      ttl: PREVIEW_TTL_SECONDS,
    })
    return value?.version === version &&
      validToken(value.token) &&
      value.expires > now
      ? value
      : null
  } catch {
    return null
  }
}
