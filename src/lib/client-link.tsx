'use client'

import Link from 'next/link'
import type { ComponentProps } from 'react'

type Props = ComponentProps<typeof Link>

/** An authorization start must run only when the shopper follows its link. */
export function ClientLink({ href, prefetch, ...props }: Props) {
  const changesAuthentication =
    typeof href === 'string' &&
    /^\/[a-z]{2}(?:-[A-Z]{2})?\/sign-(?:in|up|out)(?:[?#]|$)/.test(href)

  return (
    <Link
      href={href}
      prefetch={changesAuthentication ? false : prefetch}
      {...props}
    />
  )
}
