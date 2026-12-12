// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest'
import { hosted } from './hosted'

const originals = {
  PAAKD_HOSTED_URL: process.env.PAAKD_HOSTED_URL,
  PAAKD_API_URL: process.env.PAAKD_API_URL,
  PAAKD_STOREFRONT_KEY: process.env.PAAKD_STOREFRONT_KEY,
  SESSION_SECRET: process.env.SESSION_SECRET,
}

function setup() {
  process.env.PAAKD_HOSTED_URL = 'https://salon.paakd.com'
  process.env.PAAKD_API_URL = 'https://api.paakd.com'
  process.env.PAAKD_STOREFRONT_KEY = 'sf_test_example'
  process.env.SESSION_SECRET = 'x'.repeat(32)
}

afterEach(() => {
  for (const [name, value] of Object.entries(originals)) {
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  }
})

describe('hosted account links', () => {
  it('uses the configured paakd host and language', () => {
    setup()
    expect(hosted('/account/security', 'nl')).toBe(
      'https://salon.paakd.com/nl/account/security'
    )
  })

  it('refuses an external or protocol-relative destination', () => {
    setup()
    expect(() => hosted('//evil.example', 'nl')).toThrow()
    expect(() => hosted('https://evil.example', 'nl')).toThrow()
  })
})
