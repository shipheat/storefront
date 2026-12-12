import { createFlagEvaluationServiceAPIClient } from '@paakd/api'
import { configPropFromEnv } from '@paakd/config'
import { cookiesAllow } from '@paakd/actions/cookie-consent'
import { dedupe } from 'flags/next'

type FlagValues = Map<string, unknown>
const CACHE_MS = 30_000
const CACHE_LIMIT = 256
const cached = new Map<string, { until: number; value: Promise<FlagValues> }>()
const SUBJECT_PATTERN = /^anon_[0-9a-hjkmnp-tv-z]{26}$/
type Cookies = { get?(name: string): { value: string } | undefined }

function consentedSubject(
  cookies?: Cookies,
  headers?: { get(name: string): string | null }
): string {
  const raw = headers?.get('cookie') ?? ''
  const fromHeader = (name: string): string | undefined => {
    const entry = raw
      .split(';')
      .map(part => part.trim())
      .find(part => part.startsWith(`${name}=`))
    if (!entry) return undefined
    try {
      return decodeURIComponent(entry.slice(name.length + 1))
    } catch {
      return undefined
    }
  }
  const read = (name: string) => cookies?.get?.(name)?.value ?? fromHeader(name)
  if (!cookiesAllow(read, 'analytics')) return ''
  const id = read('paakd_aid') ?? ''
  return SUBJECT_PATTERN.test(id) ? id : ''
}

// The signed subject is included in this key: percentage decisions cannot be
// shared between visitors, while non-identifying reads still share one entry.
const readFlags = dedupe(
  async (
    locale: string,
    region: string,
    sitepath: string,
    host: string,
    subject: string
  ): Promise<FlagValues> => {
    const cacheKey = JSON.stringify([locale, region, sitepath, host, subject])
    const prior = cached.get(cacheKey)
    if (prior && prior.until > Date.now()) return prior.value

    if (cached.size >= CACHE_LIMIT) {
      cached.forEach((entry, key) => {
        if (entry.until <= Date.now()) cached.delete(key)
      })
      if (cached.size >= CACHE_LIMIT) cached.delete(cached.keys().next().value!)
    }
    const value = fetchFlags(locale, region, sitepath, host, subject)
    cached.set(cacheKey, { until: Date.now() + CACHE_MS, value })
    void value.catch(() => {
      if (cached.get(cacheKey)?.value === value) cached.delete(cacheKey)
    })
    return value
  }
)

async function fetchFlags(
  locale: string,
  region: string,
  sitepath: string,
  host: string,
  subject: string
): Promise<FlagValues> {
  const client = await createFlagEvaluationServiceAPIClient({
    conf: configPropFromEnv(),
    credential: 'storefront',
    headers: {
      'x-locale': locale,
      'x-region': region,
      'x-sitepath': sitepath,
      'x-original-host': host,
      // The API client signs a consented subject with the storefront key,
      // as it does for every storefront call; '' names nobody.
      'x-flag-subject': subject,
    },
  })
  const result = await client.getStorefrontFlagValues({})
  if (result.isErr()) throw result.error

  const values: FlagValues = new Map()
  for (const decision of result.value.flags) {
    try {
      values.set(decision.key, JSON.parse(decision.valueJson))
    } catch {
      // A malformed value is equivalent to an unavailable value.
    }
  }
  return values
}

export async function enterpriseFlagValue<T>(
  key: string,
  defaultValue: T,
  headers?: { get(name: string): string | null },
  cookies?: Cookies
): Promise<T> {
  try {
    const values = await readFlags(
      headers?.get('x-locale') ?? '',
      headers?.get('x-region') ?? '',
      headers?.get('x-sitepath') ?? '',
      headers?.get('x-original-host') ?? headers?.get('host') ?? '',
      consentedSubject(cookies, headers)
    )
    const value = values.get(key)
    if (typeof value !== typeof defaultValue) return defaultValue
    if (
      typeof defaultValue === 'object' &&
      (value === null || Array.isArray(value))
    )
      return defaultValue
    return value as T
  } catch {
    return defaultValue
  }
}
