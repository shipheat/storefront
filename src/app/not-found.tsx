import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Not Found',
  description: 'Page not found',
}

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center">
      <h1 className="text-3xl font-bold">404</h1>
      <p className="text-lg">Page not found</p>
    </div>
  )
}
