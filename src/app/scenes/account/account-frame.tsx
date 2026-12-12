'use client'

import { AccountShell, type AccountNavItem } from '@paakd/design'
import { useSelectedLayoutSegment } from 'next/navigation'
import type { ReactNode } from 'react'

import { activeAccountSection } from './nav'

export interface AccountFrameProps {
  nav: AccountNavItem[]
  customerName?: string
  signOutHref: string
  backLink?: { href: string; label: string }
  labels: { heading: string; nav: string; signedInAs: string; signOut: string }
  children: ReactNode
}

/**
 * `AccountShell` with its current section read from the URL (SF 3 task 3).
 * The shell is a client component that takes `active` as a prop; the layout
 * cannot know which child segment is rendering, so this reads it. Each section
 * is its own URL, so the menu is plain links.
 */
export function AccountFrame({
  nav,
  customerName,
  signOutHref,
  backLink,
  labels,
  children,
}: AccountFrameProps) {
  const segment = useSelectedLayoutSegment()

  return (
    <AccountShell
      nav={nav}
      active={activeAccountSection(segment)}
      signOutHref={signOutHref}
      {...(backLink ? { backLink } : {})}
      labels={labels}
      {...(customerName ? { customerName } : {})}
    >
      {children}
    </AccountShell>
  )
}
