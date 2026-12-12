import type { ReactNode } from 'react'

interface RootLayoutProps {
  children: ReactNode
  params: Promise<Record<string, string>>
  sizeGuide: ReactNode
}

export default function RootLayout({ children, sizeGuide }: RootLayoutProps) {
  return (
    <>
      {sizeGuide}
      {children}
    </>
  )
}
