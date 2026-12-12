import type { NextRequest } from 'next/server'
import { beginHostedAuth } from '../../lib/paakd'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ lang: string }> }
) {
  return beginHostedAuth(request, (await params).lang, 'signin')
}
