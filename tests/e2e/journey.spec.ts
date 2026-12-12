import { expect, test } from '@playwright/test'

import { journeyEnv, supervisedPaymentTimeoutMs } from './env'

const lang = 'en-GB'
test.use({ trace: 'off' })

test('a shopper buys a listed product and returns to the merchant shop', async ({
  page,
}) => {
  const startedAt = performance.now()
  const env = journeyEnv()
  if (env.supervisedPayment) test.setTimeout(10 * 60_000)
  await page.goto(`/${lang}`)

  await expect(
    page.getByRole('banner').getByRole('link', { name: env.shopName }).first()
  ).toBeVisible()

  // The test shop provides one published, priced, simple product for this run.
  await page.goto(`/${lang}/search?q=${encodeURIComponent(env.productName)}`)
  const productLink = page
    .locator('[data-testid="search-scene"] a[href*="/products/"]')
    .filter({ hasText: env.productName })
    .first()
  await expect(productLink).toBeVisible()
  await expect(productLink).toContainText(env.productName)
  await productLink.click()
  const productPage = page.getByTestId('product-page')
  await expect(productPage).toContainText(env.productName)
  const offer = productPage.getByTestId('buy-box-offer')
  await expect(offer.getByTestId('price-unavailable')).toHaveCount(0)
  const price = (await offer.getByTestId('price-amount').innerText()).trim()
  expect(price).not.toBe('')

  await productPage
    .getByTestId('buy-box')
    .getByRole('button', { name: /add to (basket|cart)/i })
    .click()
  const miniCartLine = page.getByTestId('mini-cart').getByTestId('cart-line')
  await expect(miniCartLine).toHaveCount(1)
  await expect(miniCartLine).toContainText(env.productName)
  await page.goto(`/${lang}/cart`)
  const cartLine = page.getByTestId('cart-line')
  await expect(cartLine).toHaveCount(1)
  await expect(cartLine).toContainText(env.productName)
  await expect(cartLine.getByTestId('price-amount')).toHaveText(price)

  await page.getByRole('link', { name: /sign in|log in/i }).click()
  await expect(page).toHaveURL(
    url => url.origin === env.hostedOrigin && url.pathname === `/${lang}/login`
  )
  await expect(
    page.getByRole('heading', { name: /log in|sign in/i })
  ).toBeVisible()
  await page.getByLabel(/email/i).fill(env.shopperEmail)
  await page.locator('input[name="password"]').fill(env.shopperPassword)
  await page.getByRole('button', { name: /^(log in|sign in)$/i }).click()
  await expect(page).toHaveURL(url => url.origin === env.storefrontOrigin)
  await expect(page.getByTestId('header-actions').first()).toContainText(
    env.shopperFirstName
  )

  await page.goto(`/${lang}/cart`)
  await expect(cartLine).toHaveCount(1)
  await expect(cartLine).toContainText(env.productName)
  const startRequest = page.waitForRequest(
    request => {
      const url = new URL(request.url())
      return (
        url.origin === env.hostedOrigin &&
        url.pathname === `/${lang}/checkout/start`
      )
    },
    { timeout: 15_000 }
  )
  await page.getByRole('button', { name: /checkout/i }).click()
  expect((await startRequest).url()).toContain(`/${lang}/checkout/start`)
  await expect(page).toHaveURL(
    url =>
      url.origin === env.hostedOrigin && url.pathname === `/${lang}/checkout`
  )
  await expect(page.getByRole('main')).toContainText(env.productName)
  await expect(page.getByRole('main')).toContainText(price)

  const contact = page.locator(
    '[data-testid="checkout-section-card"][data-section="contact"]'
  )
  if ((await contact.getAttribute('data-state')) === 'active') {
    await contact.locator('input[type="email"]').fill(env.shopperEmail)
    await contact.getByRole('button', { name: /continue/i }).click()
  } else {
    await expect(contact).toHaveAttribute('data-state', 'complete')
    await expect(contact).toContainText(env.shopperEmail)
  }

  const delivery = page.locator(
    '[data-testid="checkout-section-card"][data-section="delivery"]'
  )
  await expect(delivery).toHaveAttribute('data-state', 'active')
  await expect(page.getByTestId('shipping-options')).toBeVisible()
  const storePicker = page.getByTestId('store-picker')
  // A collection-only shop has no method tabs; its store picker is already open.
  if (!(await storePicker.isVisible())) {
    await page.getByRole('tab', { name: /collect/i }).click()
  }
  await expect(storePicker).toBeVisible()
  const pickupStore = storePicker
    .locator(
      '[data-slot="store-picker-option"]:not([data-state="unavailable"])'
    )
    .getByRole('radio')
    .first()
  await expect(pickupStore).toBeVisible()
  await pickupStore.check()
  await expect(pickupStore).toBeChecked()
  await delivery.getByTestId('checkout-delivery-continue').click()

  const payment = page.locator(
    '[data-testid="checkout-section-card"][data-section="payment"]'
  )
  await expect(payment).toHaveAttribute('data-state', 'active')
  // Collection still asks for the billing address before final consent.
  const billing = payment.getByRole('heading', { name: 'Billing address' })
  if (await billing.isVisible()) {
    await payment.getByRole('textbox', { name: 'First name' }).fill('Test')
    await payment.getByRole('textbox', { name: 'Last name' }).fill('Shopper')
    await payment
      .getByRole('textbox', { name: 'Address line 1' })
      .fill('Teststraat 1')
    await payment.getByRole('textbox', { name: 'Postcode' }).fill('1012 AB')
    await payment.getByRole('textbox', { name: 'Town' }).fill('Amsterdam')
    await payment
      .getByRole('checkbox', { name: 'Save this address to my address book' })
      .uncheck()
    await payment.getByRole('button', { name: 'Continue', exact: true }).click()
  }
  const legalCheckboxes = payment
    .getByTestId(/^legal-consent-/)
    .getByRole('checkbox')
  for (const checkbox of await legalCheckboxes.all()) {
    await checkbox.check({ timeout: 15_000 })
  }
  // The iframe shows the frontend test key; the live run also checks the
  // server's test key before payment and the resulting intent after payment.
  await expect(page.locator('iframe[src*="pk_test_"]').first()).toBeAttached()

  const card = page.frameLocator('iframe[title*="payment input"]').first()
  await card
    .getByRole('button', { name: 'Card', exact: true })
    .click({ timeout: 15_000 })
  await card
    .locator('input[name="number"]')
    .fill('4242424242424242', { timeout: 15_000 })
  await card.locator('input[name="expiry"]').fill('1235', { timeout: 15_000 })
  await card.locator('input[name="cvc"]').fill('123', { timeout: 15_000 })
  const reviewOrder = payment.getByRole('button', { name: /review order/i })
  if (await reviewOrder.isVisible()) await reviewOrder.click()
  const grossTotal = page
    .getByTestId('order-summary-rail')
    .locator(
      '[data-testid="cart-summary-total"], [data-testid="tax-breakdown-total"]'
    )
  await expect(grossTotal).toHaveCount(1)
  await expect(grossTotal.locator('span').last()).toHaveText(env.expectedTotal)
  const pay = payment.getByRole('button', { name: /place order/i })
  await expect(pay).toBeEnabled()
  if (env.supervisedPayment) {
    test.setTimeout(supervisedPaymentTimeoutMs(performance.now() - startedAt))
    process.stdout.write(
      'Supervised payment is ready. Submit once in the headed browser within eight minutes.\n'
    )
  } else {
    await pay.click()
  }
  await expect(page).toHaveURL(
    url =>
      url.origin === env.hostedOrigin &&
      url.pathname.startsWith(`/${lang}/checkout/confirmation/`),
    { timeout: env.supervisedPayment ? 8 * 60_000 : 15_000 }
  )
  const confirmation = page.getByRole('main')
  const heading = await confirmation
    .getByRole('heading', { level: 1 })
    .innerText()
  const humanOrderNumber = heading
    .trim()
    .match(/^Thank you — order (\S+) is confirmed$/)?.[1]
  expect(humanOrderNumber).toMatch(/\d/)
  expect(humanOrderNumber).not.toMatch(/^ord_/)
  const orderId = new URL(page.url()).pathname.split('/').at(-1)
  expect(orderId).toMatch(/^ord_[0-9a-hjkmnp-tv-z]{26}$/)
  expect(humanOrderNumber).not.toBe(orderId)

  const returnResponse = page.waitForResponse(response => {
    const url = new URL(response.url())
    return (
      url.origin === env.storefrontOrigin &&
      url.pathname === `/${lang}/order/return` &&
      url.searchParams.get('order') === orderId
    )
  })
  await page.getByRole('link', { name: /^back to /i }).click()
  expect((await returnResponse).status()).toBe(303)
  await expect(page).toHaveURL(
    url =>
      url.origin === env.storefrontOrigin &&
      url.pathname === `/${lang}/order/receipt` &&
      url.searchParams.get('order') === orderId
  )
  await expect(page.getByRole('main')).toContainText(orderId!)
  await page.goto(`/${lang}/cart`)
  await expect(page.getByRole('main')).toContainText(
    /basket is empty|cart is empty/i
  )
})
