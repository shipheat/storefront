import { getUserPreferredLanguage } from '@/proxy'
import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'

export async function GET(request: NextRequest) {
  const lang = await getUserPreferredLanguage(request)

  return redirect(`/${lang}${request.nextUrl.pathname.toLowerCase()}`)
}
