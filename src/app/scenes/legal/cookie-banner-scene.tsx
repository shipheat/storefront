'use client'

import { acceptDocuments, type ApplicableDocumentView } from '@paakd/actions'
import {
  CONSENT_COOKIE,
  COOKIE_SETTINGS_EVENT,
  OLD_ACCEPTED_COOKIE,
  OLD_DECLINED_COOKIE,
  consentAssignment,
  currentAnswer,
  expiredAssignment,
  migratedAnswer,
  normalizeCategories,
  type ConsentAnswer,
  type CookieCategoryName,
} from '@paakd/actions/cookie-consent'
import { CookieConsentBanner } from '@paakd/design'
import useTranslation from 'next-translate/useTranslation'
import { useEffect, useRef, useState } from 'react'

import { parseCookies, toApplicableDocument } from './adapters'
import { publishConsent } from './consent-store'

export interface CookieBannerSceneProps {
  /** The shop's applicable `cookies` document. Absent means the shop has
   * published none, and there is nothing to say. */
  document?: ApplicableDocumentView
  /**
   * Whether there is a customer session. Supplied by the layout rather than
   * sniffed here: the session cookie is sealed and httpOnly.
   */
  signedIn?: boolean
}

/** Set by the proxy only with analytics; deleted here the moment it goes. */
const ANONYMOUS_ID_COOKIE = 'paakd_aid'

/** Stores an answer for a year in this browser. */
function store(next: ConsentAnswer): void {
  window.document.cookie = consentAssignment(
    next,
    window.location.protocol === 'https:'
  )
}

const BANNER_KEYS = [
  'region',
  'ok',
  'acceptAll',
  'rejectAll',
  'choose',
  'save',
  'choicesTitle',
  'necessary',
  'necessaryHelp',
  'analytics',
  'analyticsHelp',
  'marketing',
  'marketingHelp',
] as const

/**
 * The cookie notice, mounted once in the root layout, so it covers every
 * storefront and checkout page (Phase 131, design §5).
 *
 * It owns the answer to "what did this shopper choose?":
 *
 * - every answer is one browser cookie, `paakd_cookie_consent`
 *   (`<document id>:<version>:<list>`), guest or signed in;
 * - a signed-in shopper's answer is also their acceptance row, with its
 *   categories, through `acceptDocuments(…, 'banner')` — except a first answer
 *   with no optional category, which is never sent (the 2026-09-08 rule); any
 *   change to a recorded answer is, a withdrawal included. The call carries no
 *   `x-shopper-ip`;
 * - an answer from before categories, for the current version, is migrated
 *   once (an accept is both, a decline none) and the old cookie deleted; one
 *   for an older version is not, and the banner asks again;
 * - a signed-in shopper's recorded answer counts on a new device.
 *
 * Every answer it knows is published as `paakd:consent` (`consent-store.ts`),
 * which starts and stops pixels without a reload. The footer's Cookie
 * settings link reopens the choices with the current answer.
 */
export function CookieBannerScene({
  document: consentDocument,
  signedIn = false,
}: CookieBannerSceneProps) {
  const { t } = useTranslation('common')
  // Hidden on the server and the first client render alike, so there is no
  // hydration mismatch and no flash in front of somebody who answered last
  // week. The effect below reveals it.
  const [open, setOpen] = useState(false)
  const [layer, setLayer] = useState<'first' | 'choices'>('first')
  const [answer, setAnswer] = useState<CookieCategoryName[]>([])
  const recorded = useRef(false)
  const settingsOpen = useRef(false)
  const explicit = consentDocument?.method === 'explicit'

  useEffect(() => {
    if (!consentDocument) {
      publishConsent({
        documentId: '',
        version: '',
        categories: [],
        explicit: false,
      })
      return
    }
    const jar = parseCookies(window.document.cookie)
    let current = currentAnswer(jar[CONSENT_COOKIE], consentDocument)
    if (!current) {
      current = migratedAnswer(jar, consentDocument)
      if (current) store(current)
    }
    if (jar[OLD_ACCEPTED_COOKIE] !== undefined) {
      window.document.cookie = expiredAssignment(OLD_ACCEPTED_COOKIE)
    }
    if (jar[OLD_DECLINED_COOKIE] !== undefined) {
      window.document.cookie = expiredAssignment(OLD_DECLINED_COOKIE)
    }
    // A signed-in shopper's recorded answer, on a device that has none.
    if (
      !current &&
      signedIn &&
      consentDocument.accepted &&
      consentDocument.cookieCategories
    ) {
      current = {
        documentId: consentDocument.id,
        version: consentDocument.version ?? '',
        categories: consentDocument.cookieCategories,
      }
      store(current)
    }
    recorded.current = signedIn && consentDocument.accepted
    setAnswer(current?.categories ?? [])
    setOpen(settingsOpen.current || !current)
    publishConsent({
      documentId: consentDocument.id,
      version: consentDocument.version ?? '',
      categories: explicit && current ? current.categories : [],
      explicit,
    })
  }, [consentDocument, signedIn, explicit])

  // Cookie settings: the choices, with the current answer.
  useEffect(() => {
    if (!consentDocument) return
    const reopen = () => {
      settingsOpen.current = true
      setLayer(explicit ? 'choices' : 'first')
      setOpen(true)
    }
    window.addEventListener(COOKIE_SETTINGS_EVENT, reopen)
    return () => window.removeEventListener(COOKIE_SETTINGS_EVENT, reopen)
  }, [consentDocument, explicit])

  if (!consentDocument) return null

  const decide = async (chosen: CookieCategoryName[]) => {
    if (!consentDocument) return
    // An implied notice is not consent to analytics or marketing.
    const categories = explicit ? normalizeCategories(chosen) : []
    const next: ConsentAnswer = {
      documentId: consentDocument.id,
      version: consentDocument.version ?? '',
      categories,
    }
    store(next)
    settingsOpen.current = false
    if (!categories.includes('analytics')) {
      window.document.cookie = expiredAssignment(ANONYMOUS_ID_COOKIE)
    }
    setAnswer(categories)
    setOpen(false)
    setLayer('first')
    publishConsent({ ...next, explicit })

    if (!signedIn || !explicit) return
    if (categories.length === 0 && !recorded.current) return
    const sent = await acceptDocuments(
      [{ id: next.documentId, version: next.version, cookies: categories }],
      'banner'
    )
    if (sent.status === 'success') recorded.current = true
  }

  const labels = Object.fromEntries(
    BANNER_KEYS.map(key => [key, t(`cookieBanner.${key}`)])
  )

  return (
    <CookieConsentBanner
      document={toApplicableDocument(consentDocument)}
      open={open}
      layer={layer}
      value={answer}
      labels={labels}
      onAcceptAll={() => void decide(['analytics', 'marketing'])}
      onRejectAll={() => void decide([])}
      onSave={categories => void decide(categories)}
      onAcknowledge={() => void decide([])}
    />
  )
}
