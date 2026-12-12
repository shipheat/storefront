import type { ReactNode } from 'react'

interface LayoutProps {
  children: ReactNode
}

export default function Layout({ children }: LayoutProps) {
  // SF 16 task 7: `account-layout` was a class nothing defined.
  return children
}
