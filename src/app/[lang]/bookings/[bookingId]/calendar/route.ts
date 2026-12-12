import { bookingCalendarFile } from '@paakd/actions'
import { calendarProblem } from '@app/scenes/mail-links/calendar-words'
import { URL } from 'node:url'

/**
 * GET /[lang]/bookings/[bookingId]/calendar?t= — the "add to calendar" link
 * in a booking's confirmation mail (SF 18 task 5, W4).
 *
 * The backend built `<API host>/bookings/{id}.ics?t=`, which nothing serves;
 * Phase 122 points the mail here. The `t` token (an HMAC of the booking id)
 * is the credential, so the link works on a device that has never signed in.
 * A route handler, not a page: the answer is the file itself.
 */

export const dynamic = 'force-dynamic'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ lang: string; bookingId: string }> }
) {
  const { lang, bookingId } = await params
  const token = new URL(req.url).searchParams.get('t') ?? ''

  const file = await bookingCalendarFile(bookingId, token)
  if (!file.ok) {
    return new Response(calendarProblem(lang, file.reason), {
      status: file.reason === 'not_found' ? 404 : 503,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
      },
    })
  }

  return new Response(file.content, {
    status: 200,
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': `attachment; filename="${file.fileName}"`,
      'cache-control': 'private, no-store',
      'x-robots-tag': 'noindex',
    },
  })
}
