import { render, screen } from '@testing-library/react'
import type { Route } from 'next'
import { createElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ClientLink } from './client-link'

vi.mock('next/link', () => ({
  default: ({
    prefetch,
    ...props
  }: {
    prefetch?: boolean
    href: string
    children: string
  }) => createElement('a', { ...props, 'data-prefetch': String(prefetch) }),
}))

describe('starter authorization links', () => {
  it.each([
    '/en-GB/sign-in?next=%2Fen-GB%2Fcart',
    '/nl-NL/sign-up',
    '/en-GB/sign-out',
  ])('does not prefetch %s', href => {
    render(createElement(ClientLink, { href: href as Route }, href))
    expect(screen.getByRole('link', { name: href })).toHaveAttribute(
      'data-prefetch',
      'false'
    )
  })

  it('retains normal link prefetching', () => {
    render(createElement(ClientLink, { href: '/en-GB/cart' as Route }, 'Cart'))
    expect(screen.getByRole('link', { name: 'Cart' })).not.toHaveAttribute(
      'data-prefetch',
      'false'
    )
  })
})
