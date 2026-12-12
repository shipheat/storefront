import {
  AccessoriesRail,
  AppPromo,
  CategoryRail,
  Container,
  DealCarousel,
  EventsBlock,
  HeroCarousel,
  renderSectionRows,
  sectionRegistry,
  ServiceMenu,
  StoryBlock,
  SupportGrid,
  WhyUsCards,
  type RecommendationShelfModel,
} from '@paakd/design'
import { listApplicableDocuments } from '@paakd/actions'
import createTranslation from 'next-translate/createTranslation'
import { ClientLink } from '../../../lib/client-link'
import { toApplicableDocument } from '../legal/adapters'
import { SectionSignups } from '../pages/section-signups'
import { ShelfRail } from '../recommendations/shelf-rail'
import { NewsletterSignup } from './newsletter-signup'
import type { HomeSceneModel } from './adapters'
import { EMPTY_HOME_ZONES, type HomeZones } from './home-page'
import { ZoneScene } from './zone-scene'

export interface HomeSceneProps {
  model: HomeSceneModel
  /**
   * What the CMS adds around the fixed sections (SF Phase 14 §5). Absent, or
   * every zone empty, and the page is exactly what it was.
   */
  zones?: HomeZones
  /**
   * SF 24 (W43): the shopper's `home_personalized` shelf. Absent — nothing
   * served, or nothing to show — and the page is exactly what it was.
   */
  shelf?: RecommendationShelfModel
}

/**
 * The home page, as its sections in one agreed order (DS Phase 7 §2):
 *
 *   hero → booking → events → support → categories → deals → story →
 *   why us → accessories → newsletter → app
 *
 * The order is the deliverable, and it is the same sequence the catalogue's
 * `Pages/Storefront` home story and the visual baseline freeze. Every element
 * comes from `@paakd/design`; every value comes from `adapters.ts`. Nothing
 * here maps, formats or rounds anything.
 *
 * SF Phase 14 §5 adds three CMS zones around that order — `above` before the
 * hero, `contents` after it, `below` after the last fixed section — drawn
 * through DS 22's row rules. The eleven sections and their order do not change,
 * and a zone with nothing in it draws nothing.
 *
 * SF 24 adds the shopper's own shelf after the deals, with the other rows of
 * products; it is not one of the eleven, and without one nothing is drawn.
 *
 * SF 25 (W45): a section the model does not carry is not drawn, and the
 * order of what is drawn does not change. Only the hero and the categories
 * have a source besides the CMS (the store's name, the shop's categories); the
 * sign-up is always there — the editor's newsletter section when it is filled
 * (B641), else the built-in one. The trust score is gone: it had no source but the
 * design's sample one.
 *
 * SF 28 (DB-Q1): while bookings are offered, the booking band — the first
 * services and the way to all of them — comes right after the hero and the
 * `contents` zone, before every product section.
 */
export async function HomeScene({
  model,
  zones = EMPTY_HOME_ZONES,
  shelf,
}: HomeSceneProps) {
  const { t } = createTranslation('common')
  // DS 12: the shop's own `newsletter` consent document, if it publishes one.
  // A failed read means no box is drawn — the sign-up still validates an
  // address, and no consent is claimed that was not given.
  const applicable = await listApplicableDocuments({})
  const newsletterConsent =
    applicable.status === 'success'
      ? applicable.value.find(one => one.type === 'newsletter')
      : undefined

  return (
    <div data-testid="home-scene">
      <ZoneScene
        {...(newsletterConsent
          ? { newsletterConsent: toApplicableDocument(newsletterConsent) }
          : {})}
        sections={zones.above}
        resolved={zones.resolved}
        locale={model.locale}
        zone="above"
      />
      {model.hero.length > 0 ? (
        <HeroCarousel
          slides={model.hero}
          linkComponent={ClientLink}
          labels={{
            region: t('home.heroRegion'),
            pause: t('home.heroPause'),
            play: t('home.heroPlay'),
            previousSlide: t('home.heroPreviousSlide'),
            nextSlide: t('home.heroNextSlide'),
            goToSlide: t('home.heroGoToSlide'),
            slidePosition: t('home.heroSlidePosition'),
            slide: t('home.heroSlide'),
            progress: t('home.heroProgress'),
          }}
        />
      ) : null}
      <ZoneScene
        {...(newsletterConsent
          ? { newsletterConsent: toApplicableDocument(newsletterConsent) }
          : {})}
        sections={zones.contents}
        resolved={zones.resolved}
        locale={model.locale}
        zone="contents"
      />
      {model.booking ? (
        <ServiceMenu
          data-testid="home-booking"
          title={model.booking.title}
          description={model.booking.text}
          action={model.booking.action}
          services={model.booking.services}
          locale={model.locale}
          labels={{
            book: t('home.bookingBook'),
            durationRange: t('home.bookingDurationRange'),
            from: t('listingTile.price.from'),
          }}
          linkComponent={ClientLink}
        />
      ) : null}
      {model.events ? (
        <EventsBlock
          title={model.events.title}
          {...(model.events.text ? { text: model.events.text } : {})}
          events={model.events.events}
          locale={model.locale}
          {...(model.events.cta ? { cta: model.events.cta } : {})}
          linkComponent={ClientLink}
        />
      ) : null}
      {model.support ? (
        <SupportGrid items={model.support} linkComponent={ClientLink} />
      ) : null}
      {model.categories ? (
        <CategoryRail
          title={model.categories.title}
          tiles={model.categories.tiles}
          {...(model.categories.action
            ? { action: model.categories.action }
            : {})}
          linkComponent={ClientLink}
        />
      ) : null}
      {model.deals ? (
        <DealCarousel
          title={model.deals.title}
          deals={model.deals.deals}
          {...(model.deals.cta ? { labels: { cta: model.deals.cta } } : {})}
          linkComponent={ClientLink}
        />
      ) : null}
      {shelf ? (
        <Container className="py-12">
          <ShelfRail
            shelf={shelf}
            heading={
              // B723: a shelf served for nobody is the shop's best sellers.
              shelf.personal === false
                ? t('recommended.popular')
                : t('recommended.forYou')
            }
            locale={model.locale}
          />
        </Container>
      ) : null}
      {model.story ? (
        <StoryBlock story={model.story} linkComponent={ClientLink} />
      ) : null}
      {model.whyUs ? (
        <WhyUsCards
          title={model.whyUs.title}
          cards={model.whyUs.cards}
          linkComponent={ClientLink}
        />
      ) : null}
      {model.accessories ? (
        <Container className="py-12">
          <AccessoriesRail
            products={model.accessories.products}
            title={model.accessories.title}
            {...(model.accessories.description
              ? { description: model.accessories.description }
              : {})}
            locale={model.locale}
            linkComponent={ClientLink}
          />
        </Container>
      ) : null}
      {model.newsletter ? (
        // B641: the merchant's newsletter section, drawn as the same block is
        // on a composed page; its sign-up subscribes through the sections'
        // provider, with the shop's newsletter document.
        <div data-testid="home-newsletter">
          <SectionSignups
            {...(newsletterConsent
              ? { newsletterConsent: toApplicableDocument(newsletterConsent) }
              : {})}
          >
            {renderSectionRows([model.newsletter], {
              resolved: zones.resolved,
              locale: model.locale,
              linkComponent: ClientLink,
              registry: sectionRegistry,
              showUnknown: false,
            })}
          </SectionSignups>
        </div>
      ) : (
        /*
          The built-in sign-up, while the section is empty: its band, laid out
          as when it shared it with the trust score (SF 25 took the score
          away: it had no source).
        */
        <Container testId="home-newsletter-signup" className="py-12">
          {/* DB-Q20 (DS 28): a panel in the shop's secondary colour. */}
          <div
            data-testid="home-newsletter-panel"
            className="flex flex-col items-start gap-6 rounded-section bg-brand-panel p-8 sm:flex-row sm:items-center sm:justify-between md:p-12"
          >
            {/* SF 11: the sign-up starts double opt-in; the document the visitor
              ticked is named as what they agreed to. */}
            <NewsletterSignup
              {...(newsletterConsent
                ? { consent: toApplicableDocument(newsletterConsent) }
                : {})}
            />
          </div>
        </Container>
      )}
      {model.app ? (
        <AppPromo
          title={model.app.title}
          text={model.app.text}
          image={model.app.image}
          apps={model.app.apps}
        />
      ) : null}
      <ZoneScene
        {...(newsletterConsent
          ? { newsletterConsent: toApplicableDocument(newsletterConsent) }
          : {})}
        sections={zones.below}
        resolved={zones.resolved}
        locale={model.locale}
        zone="below"
      />
    </div>
  )
}
