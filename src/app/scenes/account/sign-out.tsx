'use client'

import { logout } from '@paakd/actions'
import { Button } from '@paakd/design'
import { useState, useSyncExternalStore, type FormEvent } from 'react'

import { useStorefrontStoreApi } from '../store/use-storefront-store'

export interface SignOutLabels {
  heading: string
  body: string
  confirm: string
  pending: string
  failed: string
}

/** `useSyncExternalStore` as a hydration probe: nothing to subscribe to. */
const subscribeNothing = () => () => {}

const leaveByLoad = (href: string) => window.location.assign(href)

/**
 * Sign-out (SF 3 task 3). The account shell's and the header's "Sign out" are
 * links (`AccountShell.signOutHref`, the header's utility links), and a GET
 * must not end a session — a prefetch or a forged image tag would — so they
 * lead here, and the button posts the action.
 *
 * The action revokes the refresh token and deletes the session and cart
 * cookies. Then every session slice of the store goes back to a guest's
 * (`clearSession`: customer, token expiry, addresses, cart, wishlist count),
 * and the shopper is taken home by a full page load, not a client-side
 * navigation: the signed-in page's server payload (the store seed, with the
 * customer's email) lives in the document and in the router cache, and only
 * a new document drops both.
 */
export function SignOut({
  lang,
  labels,
  leave = leaveByLoad,
}: {
  lang: string
  labels: SignOutLabels
  /** How the page is left once signed out; a spec passes a probe. */
  leave?: (_href: string) => void
}) {
  const store = useStorefrontStoreApi()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  // The button waits for hydration: before it, a click would submit the form
  // natively (a GET to this page) and nothing would be signed out.
  const hydrated = useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false
  )

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setFailed(false)
    const result = await logout()
    if (!result.ok) {
      setPending(false)
      setFailed(true)
      return
    }
    store.getState().clearSession()
    leave(`/${lang}`)
  }

  return (
    <form
      method="post"
      data-testid="sign-out-form"
      onSubmit={event => void onSubmit(event)}
      className="mx-auto flex max-w-md flex-col gap-4 py-12"
    >
      <h1 className="text-h3">{labels.heading}</h1>
      <p className="text-body text-muted-foreground">{labels.body}</p>
      {failed ? (
        <p role="alert" className="text-body-sm text-destructive">
          {labels.failed}
        </p>
      ) : null}
      <Button
        type="submit"
        disabled={pending || !hydrated}
        className="self-start"
      >
        {pending ? labels.pending : labels.confirm}
      </Button>
    </form>
  )
}
