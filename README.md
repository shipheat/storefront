# Your storefront with paakd

This is a shop website you run on your own server. It shows your products and
published pages. paakd keeps the shop data, signs shoppers in, and handles
checkout and payment on your shop's hosted paakd pages. Shoppers return to your
website after signing in or paying.

## Set up your shop

In the paakd merchant app, open **Store → API keys → Storefront access** and
make a token for the sales channel this website serves. Register your exact
return URLs for sign-in and checkout, and the website origin for sign-in. For
example, use `https://shop.example/en-GB/auth/return` and
`https://shop.example/en-GB/order/return`. Copy the token and session secret
when they appear. You cannot see the token again after leaving that screen.

Copy `.env.example` to `.env` and set these server values:

```dotenv
PAAKD_API_URL=https://your-shop.paakd.com/enterprise
PAAKD_STOREFRONT_KEY=<your-storefront-token>
PAAKD_STOREFRONT_URL=https://shop.example
SESSION_SECRET=<your-session-secret-of-at-least-32-characters>
```

The storefront URL is this website's canonical HTTPS origin, with no path. Use
the same origin when you register the token. For local development,
`http://localhost` is allowed if you make a development token and register its
exact localhost addresses. Keep `.env` on your server. Never put the token or
session secret in browser code, a public variable, or a commit. If your sign-in
return URL uses only a language, such as `/nl/auth/return`, also set
`PAAKD_COUNTRY_REGION` to the two-letter country code for that shop (for
example, `NL`). A return URL with a full locale such as `/en-GB/auth/return`
already provides the country. The sign-in return refuses a missing or invalid
country before it exchanges the code.

## Run it

Install the pinned dependencies with `pnpm install --frozen-lockfile`, then run
`pnpm dev`. Open the local address printed by Next.js. Run `pnpm lint`,
`pnpm check-types`, `pnpm test`, and `pnpm build` before deploying.

The included `e2e` CI job places a sandbox order on every push. Configure a
dedicated test shop and test shopper, and set `PAAKD_TEST_EXPECTED_TOTAL` to the
exact formatted checkout total (for example, `€1.00`). The journey refuses to
submit payment if the final checkout total differs. Verify the provider is in
test mode and the test account's capture budget before enabling this job. The
job uses the `storefront-payment` GitHub environment; restrict which branches
can use it and require a reviewer when your repository plan supports that rule.

## Deploy it

The included `Dockerfile` builds and runs the standalone Next.js app. It uses a
public, digest-pinned Node image mirrored by paakd. Build with
`docker build -t my-storefront .` and run with
`docker run --env-file .env -p 3000:3000 my-storefront`. If you override its
`NODE_IMAGE` build argument, use a digest-pinned image from the paakd GHCR
mirror. Give the running server the four values above; do not bake them into the
image.

## Upgrade it

Each published starter version has a `v<version>` tag. Read `UPGRADING.md` for
the package changes, template files and new environment lines, then compare the
new tag with your own storefront changes before merging. paakd continues to host
shopper sign-in, account creation, checkout, payment and detailed order pages.
This starter shows the returning shopper a receipt with the order ID.
