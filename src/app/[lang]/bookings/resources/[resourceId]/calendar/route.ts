import { resourceCalendarFile } from '@paakd/actions'
import { calendarProblem } from '@app/scenes/mail-links/calendar-words'
import { URL } from 'node:url'

export const dynamic = 'force-dynamic'

/** Calendar clients use the signed link without a browser session. */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ lang: string; resourceId: string }> }
) {
  const { lang, resourceId } = await params
  const token = new URL(req.url).searchParams.get('token') ?? ''
  const file = await resourceCalendarFile(resourceId, token)
  const headers = {
    'cache-control': 'private, no-store',
    'x-robots-tag': 'noindex',
  }
  if (!file.ok) {
    return new Response(calendarProblem(lang, file.reason), {
      status: file.reason === 'not_found' ? 404 : 503,
      headers: { ...headers, 'content-type': 'text/plain; charset=utf-8' },
    })
  }
  return new Response(file.content, {
    status: 200,
    headers: {
      ...headers,
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': `inline; filename="${file.fileName}"`,
    },
  })
}
