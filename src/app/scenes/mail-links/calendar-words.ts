import deDE from '../../../../locales/de-DE/mail-links.json'
import enGB from '../../../../locales/en-GB/mail-links.json'
import enUS from '../../../../locales/en-US/mail-links.json'
import nlNL from '../../../../locales/nl-NL/mail-links.json'

/**
 * calendar-words.ts — SF 18 task 5. The sentence the calendar link answers
 * with when it has no file to give. A route handler has no translation
 * provider, so the four locales' `mail-links.calendar` words are read here;
 * an unknown locale reads the default's.
 */

type CalendarWords = (typeof enGB)['calendar']

const WORDS: ReadonlyMap<string, CalendarWords> = new Map([
  ['de-DE', deDE.calendar],
  ['en-GB', enGB.calendar],
  ['en-US', enUS.calendar],
  ['nl-NL', nlNL.calendar],
])

export function calendarProblem(
  lang: string,
  reason: 'not_found' | 'failed'
): string {
  const words = WORDS.get(lang) ?? enGB.calendar
  return reason === 'not_found' ? words.notFound : words.failed
}
