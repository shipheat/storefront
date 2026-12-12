import { expect, test } from '@playwright/test'

import { journeyEnv, supervisedPaymentTimeoutMs } from './env'

const fixture = {
  PAAKD_TEST_SHOP_ID: 'sandtoy',
  PAAKD_TEST_SHOP_NAME: 'Sandtoy',
  PAAKD_TEST_STOREFRONT_KEY: 'fixture-key',
  PAAKD_TEST_SHOPPER_EMAIL: 'shopper@example.test',
  PAAKD_TEST_SHOPPER_PASSWORD: 'fixture-password',
  PAAKD_TEST_SHOPPER_FIRST_NAME: 'Fixture',
  PAAKD_TEST_PRODUCT_NAME: 'Fixture product',
  PAAKD_TEST_EXPECTED_TOTAL: '€1.00',
  PAAKD_HOSTED_URL: 'https://sandtoy.paakd.com',
  PAAKD_API_URL: 'https://sandtoy.paakd.com/enterprise',
  PAAKD_STOREFRONT_URL: 'http://localhost:3000',
}

function withFixture(run: () => void) {
  const previous = Object.fromEntries(
    [...Object.keys(fixture), 'PAAKD_TEST_SUPERVISED_PAYMENT', 'CI'].map(
      name => [name, process.env[name]]
    )
  )
  try {
    Object.assign(process.env, fixture)
    delete process.env.PAAKD_TEST_SUPERVISED_PAYMENT
    delete process.env.CI
    run()
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  }
}

test('preserves the shopper password while refusing blank input', () => {
  withFixture(() => {
    process.env.PAAKD_TEST_SHOPPER_PASSWORD = '  fixture-password  '
    expect(journeyEnv().shopperPassword).toBe('  fixture-password  ')
    process.env.PAAKD_TEST_SHOPPER_PASSWORD = '  \t  '
    expect(() => journeyEnv()).toThrow('PAAKD_TEST_SHOPPER_PASSWORD')
  })
})

test('supervised payment is opt-in and rejected in CI', () => {
  withFixture(() => {
    expect(journeyEnv().supervisedPayment).toBe(false)
    process.env.PAAKD_TEST_SUPERVISED_PAYMENT = '1'
    expect(journeyEnv().supervisedPayment).toBe(true)
    process.env.CI = 'true'
    expect(() => journeyEnv()).toThrow('PAAKD_TEST_SUPERVISED_PAYMENT')
    delete process.env.CI
    process.env.PAAKD_TEST_SUPERVISED_PAYMENT = 'true'
    expect(() => journeyEnv()).toThrow('PAAKD_TEST_SUPERVISED_PAYMENT')
  })
})

test('supervised payment keeps eight owner minutes after slow setup', () => {
  expect(supervisedPaymentTimeoutMs(0)).toBe(10 * 60_000)
  expect(supervisedPaymentTimeoutMs(9 * 60_000)).toBe(19 * 60_000)
})

test('refuses every missing journey fixture by name', () => {
  withFixture(() => {
    for (const name of [
      'PAAKD_TEST_SHOP_ID',
      'PAAKD_TEST_SHOP_NAME',
      'PAAKD_TEST_STOREFRONT_KEY',
      'PAAKD_TEST_SHOPPER_EMAIL',
      'PAAKD_TEST_SHOPPER_PASSWORD',
      'PAAKD_TEST_SHOPPER_FIRST_NAME',
      'PAAKD_TEST_PRODUCT_NAME',
      'PAAKD_TEST_EXPECTED_TOTAL',
      'PAAKD_API_URL',
      'PAAKD_HOSTED_URL',
    ]) {
      const value = process.env[name]
      delete process.env[name]
      expect(() => journeyEnv()).toThrow(name)
      process.env[name] = value
    }
  })
})

test('refuses a hosted URL outside the approved test-shop origin', () => {
  withFixture(() => {
    process.env.PAAKD_TEST_SHOP_ID = 'other'
    expect(() => journeyEnv()).toThrow('PAAKD_HOSTED_URL')
    process.env.PAAKD_TEST_SHOP_ID = 'sandtoy'
    process.env.PAAKD_TEST_SHOP_ID = 'bad.shop'
    expect(() => journeyEnv()).toThrow('PAAKD_TEST_SHOP_ID')
    process.env.PAAKD_TEST_SHOP_ID = 'sandtoy'
    for (const url of [
      'http://sandtoy.paakd.com',
      'https://other.paakd.com',
      'https://sandtoy.paakd.com/sign-in',
      'https://sandtoy.paakd.com/?next=evil',
      'https://user:pass@sandtoy.paakd.com',
    ]) {
      process.env.PAAKD_HOSTED_URL = url
      expect(() => journeyEnv()).toThrow('PAAKD_HOSTED_URL')
    }
    process.env.PAAKD_HOSTED_URL = fixture.PAAKD_HOSTED_URL
    for (const url of [
      'https://other.paakd.com/enterprise',
      'https://sandtoy.paakd.com/',
      'https://sandtoy.paakd.com/enterprise?token=x',
      'https://user:pass@sandtoy.paakd.com/enterprise',
    ]) {
      process.env.PAAKD_API_URL = url
      expect(() => journeyEnv()).toThrow('PAAKD_API_URL')
    }
  })
})

test('accepts another approved shop when both URLs match its id', () => {
  withFixture(() => {
    process.env.PAAKD_TEST_SHOP_ID = 'pilot-2'
    process.env.PAAKD_HOSTED_URL = 'https://pilot-2.paakd.com'
    process.env.PAAKD_API_URL = 'https://pilot-2.paakd.com/enterprise'
    expect(journeyEnv().hostedOrigin).toBe('https://pilot-2.paakd.com')
  })
})

test('refuses storefront URLs that are not a bare origin', () => {
  withFixture(() => {
    for (const url of [
      'http://localhost:3000/other',
      'http://localhost:3000/?next=other',
      'http://localhost:3000/#other',
      'http://user:pass@localhost:3000',
    ]) {
      process.env.PAAKD_STOREFRONT_URL = url
      expect(() => journeyEnv()).toThrow('PAAKD_STOREFRONT_URL')
    }
  })
})
